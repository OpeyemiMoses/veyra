import { query } from '../db/pool.js';
import type { SupportedDenomination, SupportedTokenSymbol } from '../config/assets.js';
import { llmProvider } from '../integrations/llm/groq.js';
import type { LlmMessage, LlmToolDefinition } from '../integrations/llm/provider.js';
import { whatsAppClient, type WhatsAppInboundMessage } from '../integrations/whatsapp/client.js';
import { normalizePhoneNumber, sha256Hex } from '../lib/crypto.js';
import { toIsoDate } from '../lib/date.js';
import { listAuditEvents } from './audit.service.js';
import { findOwnerByWhatsAppPhone } from './auth.service.js';
import { getBusinessById, setBusinessAgentPaused } from './business.service.js';
import { getCashflowBriefing, type ForecastHorizon, type ForecastScenario } from './forecast.service.js';
import {
  handleInboundDebtorWhatsApp,
  listApprovals,
  runAutonomousCollectionSweep,
  sendCollectionWhatsAppMessage,
} from './messaging.service.js';
import { createPaymentRequest } from './payment.service.js';
import {
  calculateCollectionPriorities,
  checkReceivableDuplicates,
  createReceivable,
  listReceivables,
  markReceivablePaidOffChain,
  validateReceivableInput,
} from './receivable.service.js';
import {
  executeSupplierPayout,
  executeTreasuryConversion,
  getBusinessTreasuryOverview,
  quoteTreasuryConversion,
} from './treasury.service.js';

function normalizeDenominationInput(raw: unknown): SupportedDenomination {
  const s = String(raw ?? '').trim().toLowerCase();
  if (['usd', 'usdt', 'usd₮', '$', 'dollar', 'dollars', 'us dollar'].includes(s)) return 'USD';
  return 'NGN';
}

function normalizeTokenInput(raw: unknown): SupportedTokenSymbol {
  const s = String(raw ?? '').trim().toLowerCase();
  if (['usd', 'usdt', 'usd₮', '$', 'dollar', 'dollars'].includes(s)) return 'USDT';
  return 'cNGN';
}

function formatCleanAmount(raw: string | undefined | null, decimals = 2): string {
  if (!raw) return '0.00';
  const num = Number(String(raw).replace(/,/g, '').trim());
  if (!Number.isFinite(num)) return String(raw);
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: decimals,
  });
}

function sanitizeChatReply(text: string): string {
  return text
    .replace(/\*\*/g, '')
    .replace(/(\d+\.\d{2})\d{2,}/g, '$1')
    .replace(/\s{2,}\n/g, '\n')
    .trim();
}

const OWNER_AGENT_TOOLS: LlmToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'list_receivables',
      description: 'List receivables for the current business, optionally filtered by status or overdue only.',
      parameters: {
        type: 'object',
        properties: {
          status: {
            type: 'string',
            enum: ['open', 'partially_paid', 'paid', 'overdue', 'disputed'],
          },
          overdueOnly: { type: 'boolean' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_receivable',
      description:
        'Create a validated receivable record. ONLY call when the owner has supplied ALL required fields: debtorName, amount, denomination (NGN or USD), dueDate (YYYY-MM-DD), contactChannel (whatsapp/email/sms), and contactValue. NEVER invent missing fields.',
      parameters: {
        type: 'object',
        required: ['debtorName', 'amount', 'denomination', 'dueDate', 'contactChannel', 'contactValue'],
        properties: {
          debtorName: { type: 'string' },
          amount: { type: 'string', description: 'Decimal amount string e.g. "850000" or "250.50"' },
          denomination: { type: 'string', enum: ['NGN', 'USD'] },
          dueDate: { type: 'string', description: 'YYYY-MM-DD' },
          preferredSettlementAsset: { type: 'string', enum: ['cNGN', 'USDT'] },
          contactChannel: { type: 'string', enum: ['whatsapp', 'email', 'sms'] },
          contactValue: { type: 'string' },
          description: { type: 'string' },
          externalReference: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'calculate_collection_priority',
      description: 'Get the deterministic, explainable collection priority list for outstanding receivables.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_payment_request',
      description: 'Generate a fixed-amount Celo payment checkout link for a specific receivable ID.',
      parameters: {
        type: 'object',
        required: ['receivableId'],
        properties: {
          receivableId: { type: 'string' },
          amountOverride: { type: 'string', description: 'Optional partial/instalment amount <= outstanding' },
          expiresInHours: { type: 'number' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'send_debtor_whatsapp_reminder',
      description: 'Send a policy-checked WhatsApp payment request/reminder to a debtor for a receivable.',
      parameters: {
        type: 'object',
        required: ['receivableId'],
        properties: {
          receivableId: { type: 'string' },
          customNote: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'run_collection_sweep',
      description:
        'Run an autonomous policy-checked collection sweep across all eligible open or overdue receivables, sending WhatsApp reminders with payment links and skipping disputed, opted-out, or future-promised accounts.',
      parameters: {
        type: 'object',
        properties: {
          maxMessages: { type: 'number', description: 'Maximum reminders to send in this sweep (default 10)' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_pending_approvals',
      description: 'List pending owner approvals escalated from debtor replies (disputes, out-of-policy extensions, discount requests).',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_business_treasury_balances',
      description: 'Read live verified on-chain Celo balances (cNGN, USDT, CELO) and internal ledger reconciliation.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'preview_textile_fx_conversion',
      description:
        'Fetch a live indicative conversion quote between cNGN (Naira) and USDT (Dollars) on Celo via Textile FX v2.',
      parameters: {
        type: 'object',
        required: ['sourceAsset', 'destinationAsset', 'sourceAmountDecimal'],
        properties: {
          sourceAsset: { type: 'string', enum: ['cNGN', 'USDT'], description: 'Use cNGN when owner says Naira/NGN, USDT when owner says Dollars/USD.' },
          destinationAsset: { type: 'string', enum: ['cNGN', 'USDT'], description: 'Use cNGN when owner says Naira/NGN, USDT when owner says Dollars/USD.' },
          sourceAmountDecimal: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'convert_treasury_balance',
      description:
        'Execute a live treasury conversion between cNGN (Naira) and USDT (Dollars) via Textile FX v2 using the business Altana scoped session key. Only call when the owner explicitly asks to convert funds now.',
      parameters: {
        type: 'object',
        required: ['sourceAsset', 'destinationAsset', 'sourceAmountDecimal'],
        properties: {
          sourceAsset: { type: 'string', enum: ['cNGN', 'USDT'], description: 'Use cNGN for Naira/NGN, USDT for Dollars/USD.' },
          destinationAsset: { type: 'string', enum: ['cNGN', 'USDT'], description: 'Use cNGN for Naira/NGN, USDT for Dollars/USD.' },
          sourceAmountDecimal: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'send_supplier_payout',
      description:
        'Send a policy-capped cNGN, USDT, or native CELO payout from the business Altana smart wallet to an external Celo recipient address (e.g. supplier, contractor, vendor) using the active Altana session key with ERC-8021 attribution. Only call when the owner explicitly provides recipientName, recipientAddress (0x...), asset (cNGN, USDT, or CELO), and amountDecimal.',
      parameters: {
        type: 'object',
        required: ['recipientName', 'recipientAddress', 'asset', 'amountDecimal'],
        properties: {
          recipientName: { type: 'string' },
          recipientAddress: { type: 'string', description: 'External 0x Celo wallet address' },
          asset: { type: 'string', enum: ['cNGN', 'USDT', 'CELO'] },
          amountDecimal: { type: 'string', description: 'Decimal amount string e.g. "200", "0.50", or "1"' },
          note: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'confirm_offchain_payment',
      description:
        'Mark an open receivable as paid (or partially paid) off-chain when the business owner explicitly confirms they received a direct bank transfer, POS, or cash payment outside Celo. Stops reminders and does NOT alter on-chain Celo treasury balances.',
      parameters: {
        type: 'object',
        required: ['receivableId'],
        properties: {
          receivableId: { type: 'string', description: 'UUID of the receivable from list_receivables' },
          method: { type: 'string', enum: ['bank_transfer', 'cash', 'pos', 'other'] },
          amountDecimal: { type: 'string', description: 'Optional partial amount; omit to settle full outstanding balance' },
          reference: { type: 'string', description: 'Optional bank transfer reference or receipt note' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_cashflow_briefing',
      description: 'Get deterministic cash-flow briefing separating verified treasury funds, unpaid receivables, promises, and obligations.',
      parameters: {
        type: 'object',
        properties: {
          horizon: { type: 'string', enum: ['today', '7d', '30d', '90d'] },
          scenario: { type: 'string', enum: ['conservative', 'expected', 'optimistic'] },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_business_activity',
      description: 'Read recent append-only audit events for the business.',
      parameters: {
        type: 'object',
        properties: {
          limit: { type: 'number' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'pause_business_agent',
      description: 'Pause automated collection and treasury actions for this business.',
      parameters: {
        type: 'object',
        properties: { reason: { type: 'string' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'resume_business_agent',
      description: 'Resume automated operations for this business.',
      parameters: {
        type: 'object',
        properties: { reason: { type: 'string' } },
      },
    },
  },
];

async function executeOwnerTool(
  businessId: string,
  userId: string,
  toolName: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  switch (toolName) {
    case 'list_receivables': {
      const rows = await listReceivables(businessId, {
        status: typeof args.status === 'string' ? args.status : undefined,
        overdueOnly: typeof args.overdueOnly === 'boolean' ? args.overdueOnly : undefined,
      });
      return rows.slice(0, 15).map((r) => ({
        id: r.id,
        debtorName: r.debtor_name,
        phone: r.debtor_phone,
        denomination: r.denomination,
        outstanding: formatCleanAmount(String(Number(r.outstanding_amount_minor) / 100), 2),
        dueDate: toIsoDate(r.due_date),
        status: r.status,
        asset: r.preferred_settlement_asset,
        promisedDate: r.promised_payment_date ? toIsoDate(r.promised_payment_date) : null,
      }));
    }

    case 'create_receivable': {
      const denom = normalizeDenominationInput(args.denomination);
      const input = {
        businessId,
        actorUserId: userId,
        actorType: 'owner' as const,
        debtorName: String(args.debtorName ?? ''),
        amount: String(args.amount ?? ''),
        denomination: denom,
        dueDate: String(args.dueDate ?? ''),
        preferredSettlementAsset: args.preferredSettlementAsset
          ? normalizeTokenInput(args.preferredSettlementAsset)
          : denom === 'USD'
            ? ('USDT' as SupportedTokenSymbol)
            : ('cNGN' as SupportedTokenSymbol),
        contactChannel: String(args.contactChannel ?? 'whatsapp') as 'whatsapp' | 'email' | 'sms',
        contactValue: String(args.contactValue ?? ''),
        description: typeof args.description === 'string' ? args.description : '',
        externalReference: typeof args.externalReference === 'string' ? args.externalReference : undefined,
      };
      const { amountMinor } = validateReceivableInput(input);
      const dupes = await checkReceivableDuplicates({
        businessId,
        debtorName: input.debtorName,
        amountMinor,
        denomination: input.denomination,
        dueDate: input.dueDate,
        externalReference: input.externalReference,
      });
      if (dupes.length > 0) {
        return {
          status: 'possible_duplicate_detected',
          message: 'A matching receivable already exists. Confirm with the owner before creating a duplicate.',
          duplicates: dupes,
        };
      }
      return createReceivable(input);
    }

    case 'calculate_collection_priority':
      return calculateCollectionPriorities(businessId);

    case 'create_payment_request': {
      const pr = await createPaymentRequest({
        businessId,
        receivableId: String(args.receivableId),
        actorId: userId,
        actorType: 'owner',
        amountOverride: typeof args.amountOverride === 'string' ? args.amountOverride : undefined,
        expiresInHours: typeof args.expiresInHours === 'number' ? args.expiresInHours : undefined,
      });
      return {
        reference: pr.reference,
        amount: `${formatCleanAmount(pr.token_amount_formatted, 2)} ${pr.token_symbol}`,
        checkoutUrl: pr.checkout_url,
      };
    }

    case 'send_debtor_whatsapp_reminder': {
      const sent = await sendCollectionWhatsAppMessage({
        businessId,
        receivableId: String(args.receivableId),
        actorId: userId,
        actorType: 'owner',
        customNote: typeof args.customNote === 'string' ? args.customNote : undefined,
      });
      return {
        delivered: true,
        checkoutUrl: sent.checkoutUrl,
        providerMessageId: sent.providerMessageId,
      };
    }

    case 'run_collection_sweep':
      return runAutonomousCollectionSweep({
        businessId,
        actorId: userId,
        actorType: 'owner',
        maxMessages: typeof args.maxMessages === 'number' ? args.maxMessages : 10,
      });

    case 'list_pending_approvals':
      return listApprovals(businessId, 'pending');

    case 'get_business_treasury_balances': {
      const ov = await getBusinessTreasuryOverview(businessId);
      return {
        walletAddress: ov.walletAddress,
        verifiedBalances: {
          cNGN: `${formatCleanAmount(ov.verifiedOnChainBalances.cNGN.formatted, 2)} cNGN`,
          USDT: `${formatCleanAmount(ov.verifiedOnChainBalances.USDT.formatted, 2)} USDT`,
          CELO: `${formatCleanAmount(ov.verifiedOnChainBalances.CELO.formatted, 2)} CELO`,
        },
        reconciliationStatus:
          ov.reconciliationDrift.cNGN === '0' && ov.reconciliationDrift.USDT === '0'
            ? 'Matches internal ledger with zero drift'
            : 'Reconciliation difference detected',
        pendingConversionsCount: ov.pendingConversions.length,
      };
    }

    case 'preview_textile_fx_conversion': {
      const q = await quoteTreasuryConversion({
        businessId,
        actorId: userId,
        actorType: 'owner',
        sourceAsset: normalizeTokenInput(args.sourceAsset),
        destinationAsset: normalizeTokenInput(args.destinationAsset),
        sourceAmountDecimal: String(args.sourceAmountDecimal),
        firm: false,
      });
      if ('estimatedOutputFormatted' in q) {
        return {
          source: `${formatCleanAmount(q.sourceAmountFormatted, 2)} ${q.sourceAsset}`,
          estimatedOutput: `${formatCleanAmount(q.estimatedOutputFormatted, 2)} ${q.destinationAsset}`,
          venueFeePercent: `${((q.feeBps ?? 0) / 100).toFixed(2)}%`,
          policyStatus: q.policyDecision.decision,
        };
      }
      return q;
    }

    case 'convert_treasury_balance': {
      const sourceAsset = normalizeTokenInput(args.sourceAsset);
      const destinationAsset = normalizeTokenInput(args.destinationAsset);
      const sourceAmountDecimal = String(args.sourceAmountDecimal);
      const firmQuote = await quoteTreasuryConversion({
        businessId,
        actorId: userId,
        actorType: 'owner',
        sourceAsset,
        destinationAsset,
        sourceAmountDecimal,
        firm: true,
      });
      if (firmQuote.mode !== 'firm_quote' || !('conversion' in firmQuote) || !firmQuote.conversion?.id) {
        return firmQuote;
      }
      return executeTreasuryConversion({
        businessId,
        conversionId: String(firmQuote.conversion.id),
        actorId: userId,
        actorType: 'owner',
      });
    }

    case 'send_supplier_payout': {
      const addr = String(args.recipientAddress ?? '').trim();
      if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) {
        return { error: 'Invalid recipientAddress: must be a 0x Celo wallet address.' };
      }
      const rawAsset = String(args.asset ?? '').trim().toLowerCase();
      const payoutAsset: 'cNGN' | 'USDT' | 'CELO' =
        rawAsset === 'celo' ? 'CELO' : normalizeTokenInput(args.asset);
      return executeSupplierPayout({
        businessId,
        actorId: userId,
        actorType: 'owner',
        recipientName: String(args.recipientName ?? '').trim(),
        recipientAddress: addr as `0x${string}`,
        asset: payoutAsset,
        amountDecimal: String(args.amountDecimal ?? '').trim(),
        note: typeof args.note === 'string' ? args.note : undefined,
      });
    }

    case 'confirm_offchain_payment': {
      const recId = String(args.receivableId ?? '').trim();
      if (!recId) return { error: 'receivableId is required' };
      const methodRaw = String(args.method ?? 'bank_transfer');
      const method = (['bank_transfer', 'cash', 'pos', 'other'].includes(methodRaw)
        ? methodRaw
        : 'bank_transfer') as 'bank_transfer' | 'cash' | 'pos' | 'other';
      const settled = await markReceivablePaidOffChain({
        businessId,
        receivableId: recId,
        actorUserId: userId,
        method,
        amountDecimal: typeof args.amountDecimal === 'string' ? args.amountDecimal : undefined,
        reference: typeof args.reference === 'string' ? args.reference : undefined,
      });
      return {
        status: 'settled_offchain',
        debtorName: settled.debtorName,
        settledFormatted: `${settled.denomination} ${settled.settledFormatted}`,
        remainingFormatted: `${settled.denomination} ${settled.remainingFormatted}`,
        method: settled.method,
        note: 'Invoice updated and reminders stopped. On-chain Celo treasury balance untouched (0 drift).',
      };
    }

    case 'get_cashflow_briefing':
      return getCashflowBriefing(businessId, {
        horizon: (args.horizon as ForecastHorizon) ?? '30d',
        scenario: (args.scenario as ForecastScenario) ?? 'expected',
      });

    case 'get_business_activity':
      return listAuditEvents(businessId, {
        limit: typeof args.limit === 'number' ? args.limit : 15,
      });

    case 'pause_business_agent':
      return setBusinessAgentPaused(
        businessId,
        userId,
        true,
        typeof args.reason === 'string' ? args.reason : 'Paused via conversational agent',
      );

    case 'resume_business_agent':
      return setBusinessAgentPaused(
        businessId,
        userId,
        false,
        typeof args.reason === 'string' ? args.reason : 'Resumed via conversational agent',
      );

    default:
      return { error: `Unknown tool: ${toolName}` };
  }
}

/**
 * Run a Groq-powered Owner Agent turn scoped strictly to one business.
 * Works identically for HTTP API chat and WhatsApp Owner Chat!
 */
export async function runOwnerAgentChat(params: {
  businessId: string;
  userId: string;
  channel: 'whatsapp' | 'api_chat';
  message: string;
}) {
  const business = await getBusinessById(params.businessId);
  const todayStr = new Date().toISOString().slice(0, 10);

  // Load recent conversation history for this business + owner (compact window to stay fast & well inside TPM limits)
  const historyRes = await query<{ role: 'user' | 'assistant'; content: string }>(
    `SELECT role, content
     FROM agent_conversations
     WHERE business_id = $1 AND user_id = $2 AND role IN ('user', 'assistant')
     ORDER BY created_at DESC
     LIMIT 6`,
    [params.businessId, params.userId],
  );
  const recentHistory = historyRes.rows.reverse();

  // Save incoming owner message
  await query(
    `INSERT INTO agent_conversations (business_id, user_id, channel, role, content)
     VALUES ($1, $2, $3, 'user', $4)`,
    [params.businessId, params.userId, params.channel, params.message],
  );

  const systemPrompt = `You are Veyra, the warm, reliable revenue and treasury assistant for "${business.name}" (Operating currency: ${business.operating_denomination}, Status: ${business.status}, Agent paused: ${business.agent_paused}, Wallet: ${business.wallet_address ?? 'Not yet set up'}).
Today's date is ${todayStr}.

CURRENCY UNDERSTANDING:
- Whenever the owner says "naira", "NGN", or "₦", they mean NGN settled in cNGN on Celo.
- Whenever the owner says "dollars", "USD", or "$", they mean USD settled in USD₮ (USDT) on Celo.
- Collected USD₮ stays in USD₮ by default unless the owner asks you to convert it to cNGN (Naira) or enables auto-conversion.
- Debtors can pay an NGN (cNGN) checkout link using either cNGN or USD₮ on Celo.

STRICT FINANCIAL RULES:
1. Real money, real records: Never invent customers, invoices, balances, payments, quotes, or transaction hashes. Always call tools for live facts.
2. No guessing missing details: Creating a receivable requires debtor name, amount, currency (NGN/USD), due date (YYYY-MM-DD), and contact detail. Ask nicely for anything missing.
3. Promises are not cash: Always keep confirmed treasury balances separate from unpaid receivables and debtor promises.
4. On-chain proof only: Never say a payment is settled unless verified on Celo.
5. Be honest about blocks: If a conversion needs an active Altana session key or a fresh wallet signature, explain that warmly in one plain sentence.

TONE AND FORMATTING (CRITICAL):
- Write like a helpful, calm human finance partner in natural, pleasant sentences.
- NEVER use markdown tables (no pipes | or separator lines ---).
- NEVER use raw asterisks (**bold**), hashtags (#), code blocks, bullet dashes (-), or em-dashes (—).
- Use clean short paragraphs or simple line breaks so every reply reads effortlessly in chat${params.channel === 'whatsapp' ? ' and WhatsApp' : ''}.
- Always round displayed balances cleanly to 2 decimal places with commas (for example: 2,171.35 cNGN, 0.00 USDT, 3.22 CELO). Never show raw integer token units or 18-digit decimals.
- Whenever the owner asks for their balance or treasury, always include all three live on-chain balances clearly: cNGN (Naira), USDT (Dollars), and CELO (network gas).`;

  const messages: LlmMessage[] = [
    { role: 'system', content: systemPrompt },
    ...recentHistory.map((h) => ({ role: h.role, content: h.content })),
    { role: 'user', content: params.message },
  ];

  const executedTools: Array<{ name: string; args: Record<string, unknown>; result: unknown }> = [];
  let finalReply = '';
  let modelUsed = '';

  // Bounded tool loop (max 4 steps)
  for (let step = 0; step < 4; step++) {
    const completion = await llmProvider.chat({
      messages,
      tools: OWNER_AGENT_TOOLS,
      temperature: 0.1,
      maxTokens: 1024,
    });
    modelUsed = completion.model;

    if (!completion.toolCalls || completion.toolCalls.length === 0) {
      finalReply = completion.content?.trim() || 'Done.';
      break;
    }

    messages.push({
      role: 'assistant',
      content: completion.content,
      tool_calls: completion.toolCalls,
    });

    for (const tc of completion.toolCalls) {
      let parsedArgs: Record<string, unknown> = {};
      try {
        parsedArgs = JSON.parse(tc.function.arguments || '{}') as Record<string, unknown>;
      } catch {
        parsedArgs = {};
      }

      let toolResult: unknown;
      try {
        toolResult = await executeOwnerTool(
          params.businessId,
          params.userId,
          tc.function.name,
          parsedArgs,
        );
      } catch (err) {
        toolResult = {
          error: err instanceof Error ? err.message : String(err),
        };
      }

      executedTools.push({ name: tc.function.name, args: parsedArgs, result: toolResult });
      messages.push({
        role: 'tool',
        tool_call_id: tc.id,
        name: tc.function.name,
        content: JSON.stringify(toolResult),
      });
    }
  }

  if (!finalReply) {
    finalReply = 'I completed the requested checks. Please review the results above.';
  }
  finalReply = sanitizeChatReply(finalReply);

  // Persist assistant reply
  await query(
    `INSERT INTO agent_conversations (business_id, user_id, channel, role, content, tool_calls_json)
     VALUES ($1, $2, $3, 'assistant', $4, $5)`,
    [
      params.businessId,
      params.userId,
      params.channel,
      finalReply,
      executedTools.length > 0 ? JSON.stringify(executedTools) : null,
    ],
  );

  return {
    reply: finalReply,
    model: modelUsed,
    toolsExecuted: executedTools.map((t) => ({ name: t.name, args: t.args })),
  };
}

export async function getOwnerChatHistory(businessId: string, userId: string, limit = 50) {
  const safeLimit = Math.min(Math.max(limit, 1), 100);
  const res = await query<{
    id: string;
    role: 'user' | 'assistant';
    content: string;
    channel: string;
    created_at: string;
  }>(
    `SELECT id, role, content, channel, created_at
     FROM agent_conversations
     WHERE business_id = $1 AND user_id = $2 AND role IN ('user', 'assistant')
     ORDER BY created_at DESC
     LIMIT $3`,
    [businessId, userId, safeLimit],
  );
  return res.rows.reverse();
}

export async function clearOwnerChatHistory(businessId: string, userId: string) {
  await query(
    `DELETE FROM agent_conversations
     WHERE business_id = $1 AND user_id = $2`,
    [businessId, userId],
  );
  return { cleared: true };
}

/**
 * Inbound WhatsApp Cloud API router:
 * 1. Deduplicates by Meta providerMessageId
 * 2. Routes verified Business Owner phones -> Veyra Owner Conversational Agent
 * 3. Routes known Debtor phones -> Policy-checked Debtor Response Handler
 */
export async function processInboundWhatsAppWebhookMessage(
  msg: WhatsAppInboundMessage,
): Promise<{
  deduplicated: boolean;
  routedTo: 'owner_agent' | 'debtor_handler' | 'unrecognized';
  replySent: boolean;
  replyError?: string;
}> {
  // Replay/duplicate webhook protection
  const dedup = await query(
    `INSERT INTO webhook_events (provider, external_event_id, payload_hash)
     VALUES ('whatsapp', $1, $2)
     ON CONFLICT (provider, external_event_id) DO NOTHING
     RETURNING id`,
    [msg.providerMessageId, sha256Hex(JSON.stringify(msg))],
  );
  if (dedup.rowCount === 0) {
    return { deduplicated: true, routedTo: 'unrecognized', replySent: false };
  }

  const normalizedFrom = normalizePhoneNumber(msg.fromPhone);

  // 1. Check if sender is a registered Business Owner
  const owner = await findOwnerByWhatsAppPhone(normalizedFrom);
  if (owner) {
    let businessId = owner.activeBusinessId;
    if (!businessId) {
      const bizRes = await query<{ business_id: string }>(
        `SELECT business_id FROM business_members WHERE user_id = $1 AND status = 'active' LIMIT 1`,
        [owner.id],
      );
      businessId = bizRes.rows[0]?.business_id ?? null;
    }

    const replyText = businessId
      ? (
          await runOwnerAgentChat({
            businessId,
            userId: owner.id,
            channel: 'whatsapp',
            message: msg.text,
          })
        ).reply
      : `Hello ${owner.displayName}, you do not have a business workspace yet. Create one in Veyra first, then message me here anytime.`;

    try {
      await whatsAppClient.sendTextMessage({ toPhone: normalizedFrom, text: replyText });
      return { deduplicated: false, routedTo: 'owner_agent', replySent: true };
    } catch (err) {
      return {
        deduplicated: false,
        routedTo: 'owner_agent',
        replySent: false,
        replyError: err instanceof Error ? err.message : String(err),
      };
    }
  }

  // 2. Check if sender is a known Debtor with an open/overdue receivable.
  // Prioritize the business that most recently sent an outbound WhatsApp message to this debtor
  // so multi-business debtors always reply to the right workspace.
  const debtorMatch = await query<{
    business_id: string;
    debtor_id: string;
    receivable_id: string;
  }>(
    `SELECT r.business_id, d.id AS debtor_id, r.id AS receivable_id
     FROM debtors d
     JOIN receivables r ON r.debtor_id = d.id AND r.business_id = d.business_id
     LEFT JOIN LATERAL (
       SELECT MAX(m.created_at) AS last_outbound_at
       FROM messages m
       WHERE m.receivable_id = r.id
         AND m.direction = 'outbound'
         AND m.channel = 'whatsapp'
     ) last_msg ON TRUE
     WHERE d.phone = $1
       AND r.status IN ('open', 'overdue', 'partially_paid', 'disputed')
     ORDER BY last_msg.last_outbound_at DESC NULLS LAST, r.updated_at DESC
     LIMIT 1`,
    [normalizedFrom],
  );

  if (debtorMatch.rows[0]) {
    const match = debtorMatch.rows[0];
    const outcome = await handleInboundDebtorWhatsApp({
      businessId: match.business_id,
      debtorId: match.debtor_id,
      receivableId: match.receivable_id,
      providerMessageId: msg.providerMessageId,
      fromPhone: normalizedFrom,
      text: msg.text,
    });

    try {
      await whatsAppClient.sendTextMessage({ toPhone: normalizedFrom, text: outcome.replyText });
      return { deduplicated: false, routedTo: 'debtor_handler', replySent: true };
    } catch (err) {
      return {
        deduplicated: false,
        routedTo: 'debtor_handler',
        replySent: false,
        replyError: err instanceof Error ? err.message : String(err),
      };
    }
  }

  // 3. Unrecognized sender (neither a registered business owner nor an active debtor):
  // politely let them know this number is not linked to a Veyra business yet.
  const unlinkedReply =
    "Hi! This WhatsApp number is not linked to a Veyra business workspace yet.\n\nTo connect your business, sign in or create an account at https://veyra-web-production-00c736eb.up.railway.app/connect and save this number under Settings -> Owner WhatsApp Number.";
  try {
    await whatsAppClient.sendTextMessage({ toPhone: normalizedFrom, text: unlinkedReply });
    return { deduplicated: false, routedTo: 'unrecognized', replySent: true };
  } catch (err) {
    return {
      deduplicated: false,
      routedTo: 'unrecognized',
      replySent: false,
      replyError: err instanceof Error ? err.message : String(err),
    };
  }
}
