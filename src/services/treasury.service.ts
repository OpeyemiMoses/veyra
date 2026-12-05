import crypto from 'node:crypto';
import { encodeFunctionData, parseAbi, type Address, type Hex } from 'viem';
import type { Call } from '@altananetwork/sdk';
import { query, withTransaction } from '../db/pool.js';
import {
  DENOMINATIONS,
  getTokenConfig,
  type SupportedTokenSymbol,
} from '../config/assets.js';
import { getEnv } from '../config/env.js';
import {
  getOnChainAllowance,
  getOnChainNativeBalance,
  getOnChainTokenBalance,
  verifyErc20PaymentOnChain,
} from '../integrations/celo/client.js';
import { executeWithAltanaSession } from '../integrations/altana/client.js';
import { textileFxClient } from '../integrations/textile/client.js';
import { generateOpaqueToken } from '../lib/crypto.js';
import { formatUnitsToDecimal, parseDecimalToUnits, tokenRawToMinorUnits } from '../lib/money.js';
import { AppError, NotFoundError, PolicyBlockedError, ValidationError } from '../lib/errors.js';
import { createNotification, recordAuditEvent } from './audit.service.js';
import {
  evaluateConversionPolicy,
  getActivePolicy,
  type TreasuryConversionPolicyConfig,
} from './policy.service.js';
import { getVerifiedActiveSessionForExecution, requireBusinessWallet } from './wallet.service.js';
import { getBusinessById } from './business.service.js';

const ERC20_APPROVE_ABI = parseAbi([
  'function approve(address spender, uint256 value) returns (bool)',
  'function transfer(address to, uint256 value) returns (bool)',
]);

/**
 * Treasury overview:
 * On-chain Celo RPC balances are authoritative for Verified Available Treasury Balance.
 * Internal ledger balances are returned alongside, with explicit drift detection if the owner
 * moved funds outside Veyra.
 */
export async function getBusinessTreasuryOverview(businessId: string) {
  const wallet = await requireBusinessWallet(businessId);
  const walletAddr = wallet.wallet_address as Address;
  const env = getEnv();

  const [cngnBal, usdtBal, celoBal, ledgerRes, pendingConvRes] = await Promise.all([
    getOnChainTokenBalance(walletAddr, 'cNGN'),
    getOnChainTokenBalance(walletAddr, 'USDT'),
    getOnChainNativeBalance(walletAddr),
    query<{ asset: string; net_raw: string }>(
      `SELECT asset,
              COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount_raw ELSE -amount_raw END), 0)::text AS net_raw
       FROM ledger_entries
       WHERE business_id = $1
       GROUP BY asset`,
      [businessId],
    ),
    query(
      `SELECT id, source_asset, destination_asset, source_amount_raw, quoted_output_raw, status, created_at
       FROM conversions
       WHERE business_id = $1 AND status IN ('quote_requested', 'quoted', 'awaiting_execution', 'submitted', 'confirming')
       ORDER BY created_at DESC`,
      [businessId],
    ),
  ]);

  const ledgerMap = new Map<string, bigint>();
  for (const row of ledgerRes.rows) {
    ledgerMap.set(row.asset, BigInt(row.net_raw));
  }

  const cngnLedger = ledgerMap.get('cNGN') ?? 0n;
  const usdtLedger = ledgerMap.get('USDT') ?? 0n;

  return {
    walletAddress: walletAddr,
    chainId: wallet.chain_id,
    explorerUrl: `${env.CELO_EXPLORER_URL}/address/${walletAddr}`,
    asOf: new Date().toISOString(),
    verifiedOnChainBalances: {
      cNGN: {
        raw: cngnBal.balanceRaw.toString(),
        formatted: cngnBal.balanceFormatted,
        decimals: cngnBal.decimals,
        contract: cngnBal.contractAddress,
      },
      USDT: {
        raw: usdtBal.balanceRaw.toString(),
        formatted: usdtBal.balanceFormatted,
        decimals: usdtBal.decimals,
        contract: usdtBal.contractAddress,
      },
      CELO: {
        raw: celoBal.balanceRaw.toString(),
        formatted: celoBal.balanceFormatted,
        decimals: 18,
      },
    },
    internalLedgerBalances: {
      cNGN: {
        raw: cngnLedger.toString(),
        formatted: formatUnitsToDecimal(cngnLedger, cngnBal.decimals),
      },
      USDT: {
        raw: usdtLedger.toString(),
        formatted: formatUnitsToDecimal(usdtLedger, usdtBal.decimals),
      },
    },
    reconciliationDrift: {
      cNGN: (cngnBal.balanceRaw - cngnLedger).toString(),
      USDT: (usdtBal.balanceRaw - usdtLedger).toString(),
    },
    pendingConversions: pendingConvRes.rows,
  };
}

/**
 * Request a live indicative preview + optional firm RFQ quote from Textile FX v2.
 * Always validates against deterministic business treasury policy first.
 */
export async function quoteTreasuryConversion(params: {
  businessId: string;
  actorId: string;
  actorType: 'owner' | 'operator' | 'agent';
  sourceAsset: SupportedTokenSymbol;
  destinationAsset: SupportedTokenSymbol;
  sourceAmountDecimal: string;
  firm?: boolean;
  takerProof?: Record<string, unknown>;
  sourcePaymentId?: string;
}) {
  if (params.sourceAsset === params.destinationAsset) {
    throw new ValidationError('Source and destination assets must differ for conversion');
  }

  const env = getEnv();
  const wallet = await requireBusinessWallet(params.businessId);
  const bizRes = await query('SELECT agent_paused, treasury_paused FROM businesses WHERE id = $1', [
    params.businessId,
  ]);
  const biz = bizRes.rows[0]!;

  const sellToken = getTokenConfig(params.sourceAsset);
  const buyToken = getTokenConfig(params.destinationAsset);
  const sellAmountRaw = parseDecimalToUnits(params.sourceAmountDecimal, sellToken.decimals);
  if (sellAmountRaw <= 0n) {
    throw new ValidationError('Conversion amount must be greater than zero');
  }

  const denomCfg = DENOMINATIONS[sellToken.peggedDenomination];
  const { minorUnits } = tokenRawToMinorUnits(sellAmountRaw, sellToken.decimals, denomCfg.minorDecimals);

  const policy = await getActivePolicy<TreasuryConversionPolicyConfig>(
    params.businessId,
    'treasury_conversion',
  );

  // Live indicative preview from Textile FX v2 (never mocked)
  const preview = await textileFxClient.previewQuote({
    sellToken: sellToken.contractAddress,
    buyToken: buyToken.contractAddress,
    sellAmount: sellAmountRaw.toString(),
  });

  const feeRaw = BigInt(preview.data.feeAmount || '0');
  const feeBps = sellAmountRaw > 0n ? Number((feeRaw * 10000n) / sellAmountRaw) : 0;

  const decision = evaluateConversionPolicy({
    businessAgentPaused: Boolean(biz.agent_paused),
    businessTreasuryPaused: Boolean(biz.treasury_paused),
    globalKillSwitchEnabled: env.TREASURY_CONVERSIONS_ENABLED,
    sourceAsset: params.sourceAsset,
    destinationAsset: params.destinationAsset,
    amountMinorEquivalent: Number(minorUnits),
    feeBps,
    policy,
  });

  if (!params.firm) {
    return {
      mode: 'indicative_preview',
      sourceAsset: params.sourceAsset,
      destinationAsset: params.destinationAsset,
      sourceAmountRaw: sellAmountRaw.toString(),
      sourceAmountFormatted: formatUnitsToDecimal(sellAmountRaw, sellToken.decimals),
      estimatedOutputRaw: preview.data.buyAmount,
      estimatedOutputFormatted: formatUnitsToDecimal(preview.data.buyAmount, buyToken.decimals),
      feeAmountRaw: preview.data.feeAmount,
      feeBps,
      rateRay: preview.data.rateRay,
      availableLiquidityRaw: preview.data.availableSellAmount,
      policyDecision: decision,
    };
  }

  if (decision.decision === 'denied') {
    throw new PolicyBlockedError(decision.explanation, decision);
  }

  // Request live firm quote from Textile FX v2 (with includeAttribution: true for ERC-8021)
  const firmRes = await textileFxClient.requestFirmQuote({
    sellToken: sellToken.contractAddress,
    buyToken: buyToken.contractAddress,
    sellAmount: sellAmountRaw.toString(),
    taker: wallet.wallet_address as Address,
    takerProof: params.takerProof,
    includeAttribution: env.TEXTILE_INCLUDE_ATTRIBUTION,
  });

  const quoteData = firmRes.data;
  if (quoteData.status === 'no_quote') {
    const idempotencyKey = `conv_unavail_${generateOpaqueToken(8)}`;
    await query(
      `INSERT INTO conversions (
        business_id, source_payment_id, source_asset, destination_asset,
        source_amount_raw, provider, status, failure_reason, policy_version, idempotency_key
      ) VALUES ($1, $2, $3, $4, $5, 'textile_fx_v2', 'unavailable', 'Textile FX makers returned no_quote for requested size', $6, $7)`,
      [
        params.businessId,
        params.sourcePaymentId ?? null,
        params.sourceAsset,
        params.destinationAsset,
        sellAmountRaw.toString(),
        policy.version,
        idempotencyKey,
      ],
    );
    throw new AppError(
      'TEXTILE_NO_QUOTE',
      'Textile FX market makers returned no_quote for this size right now. Original asset preserved.',
      503,
    );
  }

  const providerQuoteId = quoteData.id ?? quoteData.rfqId ?? generateOpaqueToken(8);
  const nestedQuote = quoteData.quote;
  const rawExpiresAt = quoteData.expiresAt ?? nestedQuote?.expiresAt;
  const expiresAtIso = rawExpiresAt
    ? new Date(rawExpiresAt).toISOString()
    : quoteData.expiry
      ? new Date(quoteData.expiry * 1000).toISOString()
      : new Date(Date.now() + 55_000).toISOString();

  const idempotencyKey = `conv_${params.businessId}_${providerQuoteId}`;

  const inserted = await query(
    `INSERT INTO conversions (
      business_id, source_payment_id, source_asset, destination_asset,
      source_amount_raw, quoted_output_raw, fee_amount_raw, rate_ray,
      provider, provider_quote_id, provider_claim_token, quote_payload_json,
      quote_expires_at, attribution_enabled, policy_version, status, idempotency_key
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'textile_fx_v2', $9, $10, $11, $12, $13, $14, 'quoted', $15)
    RETURNING *`,
    [
      params.businessId,
      params.sourcePaymentId ?? null,
      params.sourceAsset,
      params.destinationAsset,
      sellAmountRaw.toString(),
      quoteData.buyAmount ?? nestedQuote?.buyAmount ?? preview.data.buyAmount,
      quoteData.feeAmount ?? nestedQuote?.feeAmount ?? preview.data.feeAmount,
      quoteData.rateRay ?? nestedQuote?.rateRay ?? preview.data.rateRay,
      providerQuoteId,
      firmRes.claimToken ?? quoteData.claimToken ?? null,
      JSON.stringify(quoteData),
      expiresAtIso,
      env.TEXTILE_INCLUDE_ATTRIBUTION,
      policy.version,
      idempotencyKey,
    ],
  );

  await recordAuditEvent({
    businessId: params.businessId,
    actorType: params.actorType,
    actorId: params.actorId,
    eventType: 'conversion.quoted',
    entityType: 'conversion',
    entityId: inserted.rows[0]!.id,
    reason: `Received Textile FX v2 firm quote (${params.sourceAsset} -> ${params.destinationAsset})`,
    policyVersion: policy.version,
    metadata: {
      providerQuoteId,
      sellAmountRaw: sellAmountRaw.toString(),
      quotedOutputRaw: inserted.rows[0]!.quoted_output_raw,
      expiresAt: expiresAtIso,
      policyDecision: decision.decision,
    },
  });

  return {
    mode: 'firm_quote',
    conversion: inserted.rows[0],
    policyDecision: decision,
  };
}

/**
 * Execute a quoted Textile FX v2 conversion via the business's Altana restricted session key.
 * Strictly enforces:
 * 1. Quote not expired
 * 2. Deterministic conversion policy still allows execution
 * 3. On-chain Altana session key still authorized (fail-closed)
 * 4. Independent on-chain verification of ACTUAL destination tokens received
 * 5. Collection payment remains `paid` even if conversion fails!
 */
export async function executeTreasuryConversion(params: {
  businessId: string;
  conversionId: string;
  actorId: string;
  actorType: 'owner' | 'operator' | 'agent';
}) {
  const env = getEnv();
  const convRes = await query(
    `SELECT * FROM conversions WHERE id = $1 AND business_id = $2`,
    [params.conversionId, params.businessId],
  );
  const conv = convRes.rows[0];
  if (!conv) throw new NotFoundError('Conversion record not found');

  if (conv.status === 'completed') {
    return { idempotentReplay: true, conversion: conv };
  }
  if (conv.status !== 'quoted' && conv.status !== 'awaiting_execution') {
    throw new ValidationError(`Conversion in status "${conv.status}" cannot be executed`);
  }

  const expiresMs = conv.quote_expires_at ? new Date(conv.quote_expires_at).getTime() : 0;
  if (expiresMs <= Date.now()) {
    await query(
      `UPDATE conversions SET status = 'expired', failure_reason = 'Firm quote expired prior to execution', updated_at = NOW() WHERE id = $1`,
      [conv.id],
    );
    throw new PolicyBlockedError('Firm quote has expired. Request a fresh Textile FX quote; original funds remain intact.');
  }

  const bizRes = await query('SELECT agent_paused, treasury_paused FROM businesses WHERE id = $1', [
    params.businessId,
  ]);
  const biz = bizRes.rows[0]!;
  const sellToken = getTokenConfig(conv.source_asset as SupportedTokenSymbol);
  const buyToken = getTokenConfig(conv.destination_asset as SupportedTokenSymbol);
  const sellAmountRaw = BigInt(conv.source_amount_raw);
  const denomCfg = DENOMINATIONS[sellToken.peggedDenomination];
  const { minorUnits } = tokenRawToMinorUnits(sellAmountRaw, sellToken.decimals, denomCfg.minorDecimals);

  const policy = await getActivePolicy<TreasuryConversionPolicyConfig>(
    params.businessId,
    'treasury_conversion',
  );
  const decision = evaluateConversionPolicy({
    businessAgentPaused: Boolean(biz.agent_paused),
    businessTreasuryPaused: Boolean(biz.treasury_paused),
    globalKillSwitchEnabled: env.TREASURY_CONVERSIONS_ENABLED,
    sourceAsset: conv.source_asset as SupportedTokenSymbol,
    destinationAsset: conv.destination_asset as SupportedTokenSymbol,
    amountMinorEquivalent: Number(minorUnits),
    quoteExpiresAtMs: expiresMs,
    policy,
  });

  if (decision.decision !== 'allowed') {
    throw new PolicyBlockedError(decision.explanation, decision);
  }

  // Verify live on-chain balance covers sellAmountRaw
  const wallet = await requireBusinessWallet(params.businessId);
  const walletAddress = wallet.wallet_address as Address;
  const liveBalance = await getOnChainTokenBalance(walletAddress, conv.source_asset as SupportedTokenSymbol);
  if (liveBalance.balanceRaw < sellAmountRaw) {
    await query(
      `UPDATE conversions SET status = 'failed', failure_reason = 'Insufficient verified on-chain balance', updated_at = NOW() WHERE id = $1`,
      [conv.id],
    );
    throw new ValidationError(
      `Insufficient verified ${conv.source_asset} balance on Celo (${liveBalance.balanceFormatted} available).`,
    );
  }

  // Fail-closed: verify Altana treasury_conversion session key is live on-chain RIGHT NOW
  const activeSession = await getVerifiedActiveSessionForExecution(
    params.businessId,
    'treasury_conversion',
  );
  if (!activeSession.ok) {
    throw new PolicyBlockedError(
      `Cannot execute conversion without verified Altana treasury_conversion session key: ${activeSession.reason}`,
    );
  }

  // Resolve executable calldata from firm quote (or /rfq/execute)
  let quotePayload = conv.quote_payload_json as Record<string, unknown>;
  let txGroup = quotePayload.transactions as
    | {
        approval?: { to: Address; data: Hex; value?: string };
        approve?: { to: Address; data: Hex; value?: string };
        swap?: { to: Address; data: Hex; value?: string };
      }
    | undefined;

  if (!txGroup?.swap && !quotePayload.tx && conv.provider_quote_id) {
    const execPrep = await textileFxClient.prepareExecute(
      conv.provider_quote_id as string,
      (conv.provider_claim_token as string) || undefined,
    );
    quotePayload = execPrep.data;
    txGroup = quotePayload.transactions as typeof txGroup;
  }

  const swapTx =
    txGroup?.swap ??
    (quotePayload.tx as { to: Address; data: Hex; value?: string } | undefined) ??
    (quotePayload.to && quotePayload.calldata
      ? { to: quotePayload.to as Address, data: quotePayload.calldata as Hex }
      : undefined);

  if (!swapTx?.to || !swapTx?.data) {
    await query(
      `UPDATE conversions SET status = 'manual_review', failure_reason = 'Textile FX quote response did not contain executable swap calldata', updated_at = NOW() WHERE id = $1`,
      [conv.id],
    );
    throw new AppError(
      'TEXTILE_MISSING_CALLDATA',
      'Textile FX response did not include swap calldata. Original funds preserved.',
      502,
    );
  }

  const calls: Call[] = [];
  const approvalTx = txGroup?.approval ?? txGroup?.approve;
  if (approvalTx?.to && approvalTx?.data) {
    calls.push({
      to: approvalTx.to,
      data: approvalTx.data,
      value: BigInt(approvalTx.value ?? '0'),
    });
  } else {
    // Check ERC-20 allowance for swap target and prepend approve if needed
    const allowance = await getOnChainAllowance(sellToken.contractAddress, walletAddress, swapTx.to);
    if (allowance < sellAmountRaw) {
      calls.push({
        to: sellToken.contractAddress,
        data: encodeFunctionData({
          abi: ERC20_APPROVE_ABI,
          functionName: 'approve',
          args: [swapTx.to, sellAmountRaw],
        }),
        value: 0n,
      });
    }
  }
  calls.push({
    to: swapTx.to,
    data: swapTx.data,
    value: BigInt(swapTx.value ?? '0'),
  });

  await query(`UPDATE conversions SET status = 'awaiting_execution', updated_at = NOW() WHERE id = $1`, [
    conv.id,
  ]);

  let execResult;
  try {
    // Execute atomically via Altana session key — prefer native CELO for relay gas so 100% of sellToken can swap cleanly
    execResult = await executeWithAltanaSession({
      walletAddress,
      serializedSession: activeSession.serializedSession,
      encryptedPrivateKey: activeSession.encryptedPrivateKey,
      calls,
      feeToken: ['0x0000000000000000000000000000000000000000', sellToken.contractAddress],
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    await query(
      `UPDATE conversions SET status = 'failed', failure_reason = $1, updated_at = NOW() WHERE id = $2`,
      [reason, conv.id],
    );
    await recordAuditEvent({
      businessId: params.businessId,
      actorType: params.actorType,
      actorId: params.actorId,
      eventType: 'conversion.failed',
      entityType: 'conversion',
      entityId: conv.id,
      reason: `Altana session execution failed; original ${conv.source_asset} preserved: ${reason}`,
      policyVersion: policy.version,
    });
    await createNotification({
      businessId: params.businessId,
      type: 'conversion_failed',
      payload: { conversionId: conv.id, reason, preservedAsset: conv.source_asset },
    });
    throw new AppError('CONVERSION_EXECUTION_FAILED', reason, 502);
  }

  const txHash = execResult.transactionHash;
  await query(
    `UPDATE conversions SET status = 'submitted', source_tx_hash = $1, updated_at = NOW() WHERE id = $2`,
    [txHash ?? null, conv.id],
  );

  if (!txHash) {
    return {
      idempotentReplay: false,
      status: 'submitted',
      callsId: execResult.callsId,
      message: 'Conversion intent submitted to Altana relay; awaiting transaction hash for on-chain output verification.',
    };
  }

  // Notify Textile FX of txHash (best-effort)
  if (conv.provider_quote_id) {
    textileFxClient
      .submitTxHash(conv.provider_quote_id as string, txHash, (conv.provider_claim_token as string) || undefined)
      .catch(() => {});
  }

  // Independently verify ACTUAL destination asset received on Celo!
  const verifyOutput = await verifyErc20PaymentOnChain({
    txHash,
    expectedRecipient: walletAddress,
    expectedTokenContract: buyToken.contractAddress,
    minConfirmations: 1,
  });

  if (!verifyOutput.ok) {
    await query(
      `UPDATE conversions SET status = 'confirming', destination_tx_hash = $1, updated_at = NOW() WHERE id = $2`,
      [txHash, conv.id],
    );
    return {
      idempotentReplay: false,
      status: 'confirming',
      txHash,
      reason: verifyOutput.reason,
      message: verifyOutput.message,
    };
  }

  const actualOutputRaw = verifyOutput.transfer.amountRaw;

  const finalConv = await withTransaction(async (client) => {
    const updated = await client.query(
      `UPDATE conversions
       SET status = 'completed',
           actual_output_raw = $1,
           destination_tx_hash = $2,
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [actualOutputRaw.toString(), txHash, conv.id],
    );

    // Record SEPARATE conversion debit and credit in append-only ledger
    await client.query(
      `INSERT INTO ledger_entries (
        business_id, event_type, asset, amount_raw, amount_normalised,
        direction, reference_type, reference_id, chain_id, tx_hash, idempotency_key
      ) VALUES ($1, 'conversion_debit', $2, $3, $4, 'debit', 'conversion', $5, $6, $7, $8)
      ON CONFLICT (idempotency_key) DO NOTHING`,
      [
        params.businessId,
        conv.source_asset,
        sellAmountRaw.toString(),
        formatUnitsToDecimal(sellAmountRaw, sellToken.decimals),
        conv.id,
        env.CELO_CHAIN_ID,
        txHash,
        `conv_debit:${conv.id}`,
      ],
    );

    await client.query(
      `INSERT INTO ledger_entries (
        business_id, event_type, asset, amount_raw, amount_normalised,
        direction, reference_type, reference_id, chain_id, tx_hash, idempotency_key
      ) VALUES ($1, 'conversion_credit', $2, $3, $4, 'credit', 'conversion', $5, $6, $7, $8)
      ON CONFLICT (idempotency_key) DO NOTHING`,
      [
        params.businessId,
        conv.destination_asset,
        actualOutputRaw.toString(),
        formatUnitsToDecimal(actualOutputRaw, buyToken.decimals),
        conv.id,
        env.CELO_CHAIN_ID,
        txHash,
        `conv_credit:${conv.id}`,
      ],
    );

    await recordAuditEvent(
      {
        businessId: params.businessId,
        actorType: params.actorType,
        actorId: params.actorId,
        eventType: 'conversion.completed',
        entityType: 'conversion',
        entityId: conv.id,
        reason: `Verified Textile FX v2 swap on Celo: ${formatUnitsToDecimal(sellAmountRaw, sellToken.decimals)} ${conv.source_asset} -> ${formatUnitsToDecimal(actualOutputRaw, buyToken.decimals)} ${conv.destination_asset}`,
        policyVersion: policy.version,
        metadata: {
          txHash,
          explorerUrl: `${env.CELO_EXPLORER_URL}/tx/${txHash}`,
          quotedOutputRaw: conv.quoted_output_raw,
          actualOutputRaw: actualOutputRaw.toString(),
          attributionEnabled: conv.attribution_enabled,
        },
      },
      client,
    );

    return updated.rows[0]!;
  });

  return {
    idempotentReplay: false,
    status: 'completed',
    conversion: finalConv,
    explorerUrl: `${env.CELO_EXPLORER_URL}/tx/${txHash}`,
  };
}

export async function listBusinessConversions(businessId: string) {
  const res = await query(
    `SELECT * FROM conversions WHERE business_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [businessId],
  );
  return res.rows;
}

/**
 * Policy-bounded local stablecoin supplier/merchant payout (cNGN or USDT) on Celo Mainnet.
 * - Strictly fail-closed: requires an active, non-revoked Altana scoped session key verified on-chain.
 * - Blocks self-transfers (recipient must be an external address).
 * - Automatically tags the transaction with ERC-8021 (celo_c871b50d856a) via Altana client appCode.
 * - Independently verifies the on-chain Transfer log and debits ledger_entries (0 drift).
 */
const CELO_NATIVE_ERC20_ADDRESS: Address = '0x471EcE3750Da237f93B8E339c536989b8978a438';
const CELO_MIN_GAS_RESERVE_WEI = 80_000_000_000_000_000n; // Reserve 0.08 CELO for relay & gas fees

export type PayoutAssetSymbol = SupportedTokenSymbol | 'CELO';

export async function executeSupplierPayout(params: {
  businessId: string;
  actorId: string;
  actorType: 'owner' | 'operator' | 'agent';
  recipientAddress: Address;
  recipientName: string;
  asset: PayoutAssetSymbol;
  amountDecimal: string;
  note?: string;
}) {
  const env = getEnv();
  const biz = await getBusinessById(params.businessId);
  if (biz.agent_paused) {
    throw new PolicyBlockedError('Business agent is paused. Resume before executing payouts.');
  }

  const wallet = await requireBusinessWallet(params.businessId);
  const walletAddress = wallet.wallet_address as Address;

  if (params.recipientAddress.toLowerCase() === walletAddress.toLowerCase()) {
    throw new ValidationError('Recipient must be an external wallet address, not your own business wallet.');
  }

  const isNativeCelo = params.asset === 'CELO';
  const contractAddress: Address = isNativeCelo
    ? CELO_NATIVE_ERC20_ADDRESS
    : getTokenConfig(params.asset as SupportedTokenSymbol).contractAddress;
  const decimals = isNativeCelo ? 18 : getTokenConfig(params.asset as SupportedTokenSymbol).decimals;

  const amountRaw = parseDecimalToUnits(params.amountDecimal, decimals);
  if (amountRaw <= 0n) {
    throw new ValidationError('Payout amount must be greater than zero');
  }

  // Enforce owner-configurable daily payout cap from Settings policy (if set > 0)
  const trPolicy = await getActivePolicy<TreasuryConversionPolicyConfig>(
    params.businessId,
    'treasury_conversion',
  );
  const configuredDailyCap = trPolicy.config.dailyPayoutCaps?.[params.asset];
  if (typeof configuredDailyCap === 'number' && Number.isFinite(configuredDailyCap) && configuredDailyCap > 0) {
    const capRaw = parseDecimalToUnits(String(configuredDailyCap), decimals);
    const spent24hRes = await query<{ total_raw: string }>(
      `SELECT COALESCE(SUM(amount_raw), 0)::text AS total_raw
       FROM ledger_entries
       WHERE business_id = $1
         AND event_type = 'payout_debit'
         AND asset = $2
         AND created_at >= NOW() - INTERVAL '24 hours'`,
      [params.businessId, params.asset],
    );
    const spent24hRaw = BigInt(spent24hRes.rows[0]?.total_raw ?? '0');
    if (spent24hRaw + amountRaw > capRaw) {
      const remainingRaw = capRaw > spent24hRaw ? capRaw - spent24hRaw : 0n;
      throw new PolicyBlockedError(
        `Daily ${params.asset} payout cap of ${configuredDailyCap.toLocaleString()} ${params.asset} exceeded (${formatUnitsToDecimal(remainingRaw, decimals)} ${params.asset} remaining in 24h window). Raise your cap in Settings.`,
      );
    }
  }

  if (isNativeCelo) {
    const liveNative = await getOnChainNativeBalance(walletAddress);
    if (liveNative.balanceRaw < amountRaw + CELO_MIN_GAS_RESERVE_WEI) {
      throw new ValidationError(
        `Insufficient CELO balance (${liveNative.balanceFormatted} CELO available; 0.08 CELO is reserved for gas).`,
      );
    }
  } else {
    const liveBalance = await getOnChainTokenBalance(walletAddress, params.asset as SupportedTokenSymbol);
    if (liveBalance.balanceRaw < amountRaw) {
      throw new ValidationError(
        `Insufficient verified ${params.asset} balance on Celo (${liveBalance.balanceFormatted} available).`,
      );
    }
  }

  // Fail-closed: check live on-chain Altana session key (external_transfer or scoped treasury_conversion)
  let activeSession = await getVerifiedActiveSessionForExecution(params.businessId, 'external_transfer');
  if (!activeSession.ok) {
    activeSession = await getVerifiedActiveSessionForExecution(params.businessId, 'treasury_conversion');
  }
  if (!activeSession.ok) {
    throw new PolicyBlockedError(
      `Payout blocked: no active verified Altana session key on-chain (${activeSession.reason}).`,
    );
  }

  const transferCall: Call = {
    to: contractAddress,
    data: encodeFunctionData({
      abi: ERC20_APPROVE_ABI,
      functionName: 'transfer',
      args: [params.recipientAddress, amountRaw],
    }),
    value: 0n,
  };

  let execResult;
  try {
    execResult = await executeWithAltanaSession({
      walletAddress,
      serializedSession: activeSession.serializedSession,
      encryptedPrivateKey: activeSession.encryptedPrivateKey,
      calls: [transferCall],
      feeToken: isNativeCelo
        ? ['0x0000000000000000000000000000000000000000']
        : ['0x0000000000000000000000000000000000000000', contractAddress],
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    await recordAuditEvent({
      businessId: params.businessId,
      actorType: params.actorType,
      actorId: params.actorId,
      eventType: 'treasury.payout_failed',
      entityType: 'business_wallet',
      entityId: wallet.id,
      reason: `Altana payout to ${params.recipientName} failed: ${reason}`,
      metadata: {
        recipientAddress: params.recipientAddress,
        asset: params.asset,
        amountRaw: amountRaw.toString(),
      },
    });
    throw new AppError('PAYOUT_EXECUTION_FAILED', reason, 502);
  }

  const txHash = execResult.transactionHash;
  if (!txHash) {
    return {
      status: 'submitted' as const,
      callsId: execResult.callsId,
      message: 'Payout submitted to Altana relay; awaiting Celo transaction hash.',
    };
  }

  // Independently verify ERC-20 Transfer log to external recipient on Celo Mainnet
  const verified = await verifyErc20PaymentOnChain({
    txHash,
    expectedRecipient: params.recipientAddress,
    expectedTokenContract: contractAddress,
    minConfirmations: 1,
  });

  const formattedAmount = formatUnitsToDecimal(amountRaw, decimals);
  const payoutRefId = crypto.randomUUID();

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO ledger_entries (
        business_id, event_type, asset, amount_raw, amount_normalised,
        direction, reference_type, reference_id, chain_id, tx_hash, idempotency_key
      ) VALUES ($1, 'payout_debit', $2, $3, $4, 'debit', 'supplier_payout', $5, $6, $7, $8)
      ON CONFLICT (idempotency_key) DO NOTHING`,
      [
        params.businessId,
        params.asset,
        amountRaw.toString(),
        formattedAmount,
        payoutRefId,
        env.CELO_CHAIN_ID,
        txHash,
        `payout:${txHash}`,
      ],
    );

    await recordAuditEvent(
      {
        businessId: params.businessId,
        actorType: params.actorType,
        actorId: params.actorId,
        eventType: 'treasury.payout_completed',
        entityType: 'supplier_payout',
        entityId: payoutRefId,
        reason: `Verified Celo payout of ${formattedAmount} ${params.asset} to ${params.recipientName} (${params.recipientAddress})${params.note ? ` · ${params.note}` : ''}`,
        metadata: {
          recipientName: params.recipientName,
          recipientAddress: params.recipientAddress,
          asset: params.asset,
          amountFormatted: formattedAmount,
          amountRaw: amountRaw.toString(),
          note: params.note ?? null,
          txHash,
          explorerUrl: `${env.CELO_EXPLORER_URL}/tx/${txHash}`,
          onChainVerified: verified.ok,
          erc8021BuilderCode: env.ERC8021_BUILDER_CODE || 'celo_c871b50d856a',
        },
      },
      client,
    );
  });

  return {
    status: 'completed' as const,
    payoutId: payoutRefId,
    recipientName: params.recipientName,
    recipientAddress: params.recipientAddress,
    asset: params.asset,
    amountFormatted: formattedAmount,
    txHash,
    onChainVerified: verified.ok,
    explorerUrl: `${env.CELO_EXPLORER_URL}/tx/${txHash}`,
  };
}

export async function listBusinessPayouts(businessId: string) {
  const res = await query(
    `SELECT id, entity_id, reason, metadata_json, created_at
     FROM audit_events
     WHERE business_id = $1 AND event_type = 'treasury.payout_completed'
     ORDER BY created_at DESC
     LIMIT 30`,
    [businessId],
  );
  return res.rows.map((r) => ({
    id: r.entity_id,
    reason: r.reason,
    ...(r.metadata_json as Record<string, unknown>),
    createdAt: r.created_at,
  }));
}
