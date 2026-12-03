import { query } from '../db/pool.js';
import type { SupportedDenomination, SupportedTokenSymbol } from '../config/assets.js';
import { llmProvider } from '../integrations/llm/groq.js';
import type { LlmMessage, LlmToolDefinition } from '../integrations/llm/provider.js';
import { whatsAppClient, type WhatsAppInboundMessage } from '../integrations/whatsapp/client.js';
import { sha256Hex } from '../lib/crypto.js';
import { listAuditEvents } from './audit.service.js';
import { findOwnerByWhatsAppPhone } from './auth.service.js';
import { getBusinessById, setBusinessAgentPaused } from './business.service.js';
import { getCashflowBriefing, type ForecastHorizon, type ForecastScenario } from './forecast.service.js';
import { handleInboundDebtorWhatsApp, sendCollectionWhatsAppMessage } from './messaging.service.js';
import { createPaymentRequest } from './payment.service.js';
import {
  calculateCollectionPriorities,
  checkReceivableDuplicates,
  createReceivable,
  listReceivables,
  validateReceivableInput,
} from './receivable.service.js';
import { getBusinessTreasuryOverview, quoteTreasuryConversion } from './treasury.service.js';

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
      name: 'get_business_treasury_balances',
      description: 'Read live verified on-chain Celo balances (cNGN, USDT, CELO) and internal ledger reconciliation.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'preview_textile_fx_conversion',
      description: 'Fetch a live indicative conversion quote between cNGN and USDT on Celo via Textile FX v2.',
      parameters: {
        type: 'object',
        required: ['sourceAsset', 'destinationAsset', 'sourceAmountDecimal'],
        properties: {
          sourceAsset: { type: 'string', enum: ['cNGN', 'USDT'] },
          destinationAsset: { type: 'string', enum: ['cNGN', 'USDT'] },
          sourceAmountDecimal: { type: 'string' },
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
    case 'list_receivables':
      return listReceivables(businessId, {
        status: typeof args.status === 'string' ? args.status : undefined,
        overdueOnly: typeof args.overdueOnly === 'boolean' ? args.overdueOnly : undefined,
      });

    case 'create_receivable': {
      const input = {
        businessId,
        actorUserId: userId,
        actorType: 'owner' as const,
        debtorName: String(args.debtorName ?? ''),
        amount: String(args.amount ?? ''),
        denomination: String(args.denomination ?? 'NGN') as SupportedDenomination,
        dueDate: String(args.dueDate ?? ''),
        preferredSettlementAsset: args.preferredSettlementAsset
          ? (String(args.preferredSettlementAsset) as SupportedTokenSymbol)
          : undefined,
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

    case 'create_payment_request':
      return createPaymentRequest({
        businessId,
        receivableId: String(args.receivableId),
        actorId: userId,
        actorType: 'owner',
        amountOverride: typeof args.amountOverride === 'string' ? args.amountOverride : undefined,
        expiresInHours: typeof args.expiresInHours === 'number' ? args.expiresInHours : undefined,
      });

    case 'send_debtor_whatsapp_reminder':
      return sendCollectionWhatsAppMessage({
        businessId,
        receivableId: String(args.receivableId),
        actorId: userId,
        actorType: 'owner',
        customNote: typeof args.customNote === 'string' ? args.customNote : undefined,
      });

    case 'get_business_treasury_balances':
      return getBusinessTreasuryOverview(businessId);

    case 'preview_textile_fx_conversion':
      return quoteTreasuryConversion({
        businessId,
        actorId: userId,
        actorType: 'owner',
        sourceAsset: String(args.sourceAsset) as SupportedTokenSymbol,
        destinationAsset: String(args.destinationAsset) as SupportedTokenSymbol,
        sourceAmountDecimal: String(args.sourceAmountDecimal),
        firm: false,
      });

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

  // Load recent conversation history for this business + owner
  const historyRes = await query<{ role: 'user' | 'assistant'; content: string }>(
    `SELECT role, content
     FROM agent_conversations
     WHERE business_id = $1 AND user_id = $2 AND role IN ('user', 'assistant')
     ORDER BY created_at DESC
     LIMIT 10`,
    [params.businessId, params.userId],
  );
  const recentHistory = historyRes.rows.reverse();

  // Save incoming owner message
  await query(
    `INSERT INTO agent_conversations (business_id, user_id, channel, role, content)
     VALUES ($1, $2, $3, 'user', $4)`,
    [params.businessId, params.userId, params.channel, params.message],
  );

  const systemPrompt = `You are Veyra, the intelligent business revenue and treasury operator for "${business.name}" (Operating Denomination: ${business.operating_denomination}, Status: ${business.status}, Agent Paused: ${business.agent_paused}, Wallet: ${business.wallet_address ?? 'NOT PROVISIONED'}).
Today's date is ${todayStr}.

STRICT FINANCIAL RULES:
1. Real money, real records: NEVER fabricate customers, receivables, balances, payments, quotes, or transaction hashes. Always call tools for live facts.
2. No silent invention: When creating a receivable, ALL of debtor name, amount, denomination (NGN/USD), due date (YYYY-MM-DD), contact channel, and contact value are required. If any is missing, ask the owner clearly instead of guessing.
3. Promises are NOT cash: Always separate verified on-chain balances from unpaid receivables and debtor promises.
4. On-chain evidence is authoritative: Never claim a crypto payment is paid unless verified on Celo.
5. Respect policy blocks and unconfigured integrations honestly — if a tool returns an error or missing configuration, report the exact reason transparently.
6. Keep responses concise, executive, and clear${params.channel === 'whatsapp' ? ' (formatted cleanly for WhatsApp)' : ''}.`;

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

  // 1. Check if sender is a registered Business Owner
  const owner = await findOwnerByWhatsAppPhone(msg.fromPhone);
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
      await whatsAppClient.sendTextMessage({ toPhone: msg.fromPhone, text: replyText });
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

  // 2. Check if sender is a known Debtor with an open/overdue receivable
  const debtorMatch = await query<{
    business_id: string;
    debtor_id: string;
    receivable_id: string;
  }>(
    `SELECT r.business_id, d.id AS debtor_id, r.id AS receivable_id
     FROM debtors d
     JOIN receivables r ON r.debtor_id = d.id AND r.business_id = d.business_id
     WHERE d.phone = $1
       AND r.status IN ('open', 'overdue', 'partially_paid', 'disputed')
     ORDER BY r.updated_at DESC
     LIMIT 1`,
    [msg.fromPhone],
  );

  if (debtorMatch.rows[0]) {
    const match = debtorMatch.rows[0];
    const outcome = await handleInboundDebtorWhatsApp({
      businessId: match.business_id,
      debtorId: match.debtor_id,
      receivableId: match.receivable_id,
      providerMessageId: msg.providerMessageId,
      fromPhone: msg.fromPhone,
      text: msg.text,
    });

    try {
      await whatsAppClient.sendTextMessage({ toPhone: msg.fromPhone, text: outcome.replyText });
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

  return { deduplicated: false, routedTo: 'unrecognized', replySent: false };
}
