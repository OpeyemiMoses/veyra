import type { Address, Hex } from 'viem';
import { query, withTransaction } from '../db/pool.js';
import {
  assertMatchingSettlementAsset,
  DENOMINATIONS,
  getTokenConfig,
  type SupportedDenomination,
  type SupportedTokenSymbol,
} from '../config/assets.js';
import { getEnv } from '../config/env.js';
import { verifyErc20PaymentOnChain } from '../integrations/celo/client.js';
import { textileFxClient } from '../integrations/textile/client.js';
import { generateOpaqueToken, sha256Hex } from '../lib/crypto.js';
import {
  formatUnitsToDecimal,
  parseDecimalToUnits,
  scaleUnits,
  tokenRawToMinorUnits,
} from '../lib/money.js';
import { ConflictError, NotFoundError, ValidationError } from '../lib/errors.js';
import { createNotification, recordAuditEvent } from './audit.service.js';
import { getActivePolicy, type TreasuryConversionPolicyConfig } from './policy.service.js';
import { executeTreasuryConversion, quoteTreasuryConversion } from './treasury.service.js';
import { requireBusinessWallet } from './wallet.service.js';

/**
 * Create a fixed-amount, receivable-specific Celo payment request.
 * Enforces:
 * - Server computes payable amount (never client-editable)
 * - Dedicated business Altana wallet is always the recipient
 * - Supersedes any prior open payment request on the same receivable (prevents concurrent overcollection!)
 */
export async function createPaymentRequest(params: {
  businessId: string;
  receivableId: string;
  actorId: string;
  actorType: 'owner' | 'operator' | 'agent';
  amountOverride?: string; // e.g., approved instalment amount <= outstanding
  expiresInHours?: number;
  idempotencyKey?: string;
}) {
  const env = getEnv();
  const wallet = await requireBusinessWallet(params.businessId);

  const recvRes = await query(
    `SELECT r.*, d.display_name AS debtor_name
     FROM receivables r
     JOIN debtors d ON d.id = r.debtor_id
     WHERE r.id = $1 AND r.business_id = $2`,
    [params.receivableId, params.businessId],
  );
  const receivable = recvRes.rows[0];
  if (!receivable) throw new NotFoundError('Receivable not found');

  const outstandingMinor = BigInt(receivable.outstanding_amount_minor);
  if (outstandingMinor <= 0n || receivable.status === 'paid' || receivable.status === 'cancelled') {
    throw new ValidationError(`Cannot create payment request for receivable in status "${receivable.status}"`);
  }

  const denomination = receivable.denomination as SupportedDenomination;
  const settlementAsset = receivable.preferred_settlement_asset as SupportedTokenSymbol;
  assertMatchingSettlementAsset(denomination, settlementAsset);

  const denomCfg = DENOMINATIONS[denomination];
  const tokenCfg = getTokenConfig(settlementAsset);

  let payableMinor = outstandingMinor;
  if (params.amountOverride) {
    const requestedMinor = parseDecimalToUnits(params.amountOverride, denomCfg.minorDecimals);
    if (requestedMinor <= 0n) {
      throw new ValidationError('Payment request amount must be greater than zero');
    }
    if (requestedMinor > outstandingMinor) {
      throw new ValidationError('Payment request amount cannot exceed receivable outstanding balance');
    }
    payableMinor = requestedMinor;
  }

  const tokenAmountRaw = scaleUnits(payableMinor, denomCfg.minorDecimals, tokenCfg.decimals);
  const expiresHours = Math.min(Math.max(params.expiresInHours ?? 72, 1), 336);
  const expiresAt = new Date(Date.now() + expiresHours * 60 * 60 * 1000).toISOString();
  const reference = `VEY-${generateOpaqueToken(8).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10)}`;
  const idempotencyKey =
    params.idempotencyKey ??
    sha256Hex(`${params.businessId}:${params.receivableId}:${payableMinor.toString()}:${reference}`);

  // Idempotent return if same idempotency_key already exists
  const existing = await query(
    `SELECT * FROM payment_requests WHERE idempotency_key = $1 AND business_id = $2`,
    [idempotencyKey, params.businessId],
  );
  if (existing.rows[0]) {
    return formatPaymentRequestOutput(existing.rows[0], env.APP_BASE_URL);
  }

  const created = await withTransaction(async (client) => {
    // Expire any previous awaiting_payment requests for this receivable to prevent concurrent double collection
    await client.query(
      `UPDATE payment_requests
       SET status = 'expired', updated_at = NOW()
       WHERE business_id = $1 AND receivable_id = $2 AND status IN ('created', 'awaiting_payment')`,
      [params.businessId, params.receivableId],
    );

    const res = await client.query(
      `INSERT INTO payment_requests (
        business_id, receivable_id, reference, amount_minor, token_amount_raw,
        denomination, token_symbol, token_contract, token_decimals, chain_id,
        recipient_wallet, expires_at, status, idempotency_key
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'awaiting_payment', $13)
      RETURNING *`,
      [
        params.businessId,
        params.receivableId,
        reference,
        payableMinor.toString(),
        tokenAmountRaw.toString(),
        denomination,
        tokenCfg.symbol,
        tokenCfg.contractAddress,
        tokenCfg.decimals,
        tokenCfg.chainId,
        wallet.wallet_address,
        expiresAt,
        idempotencyKey,
      ],
    );

    await recordAuditEvent(
      {
        businessId: params.businessId,
        actorType: params.actorType,
        actorId: params.actorId,
        eventType: 'payment_request.created',
        entityType: 'payment_request',
        entityId: res.rows[0]!.id,
        reason: `Generated fixed-amount ${tokenCfg.symbol} payment request for receivable ${params.receivableId}`,
        metadata: {
          reference,
          amountMinor: payableMinor.toString(),
          tokenAmountRaw: tokenAmountRaw.toString(),
          tokenSymbol: tokenCfg.symbol,
          recipientWallet: wallet.wallet_address,
          expiresAt,
        },
      },
      client,
    );

    return res.rows[0]!;
  });

  return formatPaymentRequestOutput(created, env.APP_BASE_URL);
}

function formatPaymentRequestOutput(row: Record<string, unknown>, baseUrl: string) {
  const tokenDecimals = Number(row.token_decimals);
  return {
    ...row,
    reference: String(row.reference),
    token_symbol: String(row.token_symbol),
    token_amount_formatted: formatUnitsToDecimal(String(row.token_amount_raw), tokenDecimals),
    checkout_url: `${baseUrl}/pay/${row.reference}`,
  };
}

/**
 * Public checkout payload: exposes ONLY the minimal data needed to pay a specific request.
 * Never exposes internal business records, debtor history, or other receivables.
 */
export async function getPublicPaymentRequest(publicReference: string) {
  const res = await query(
    `SELECT pr.reference, pr.amount_minor, pr.token_amount_raw, pr.denomination,
            pr.token_symbol, pr.token_contract, pr.token_decimals, pr.chain_id,
            pr.recipient_wallet, pr.expires_at, pr.status,
            b.name AS business_name,
            r.external_reference AS invoice_reference,
            r.description AS obligation_description
     FROM payment_requests pr
     JOIN businesses b ON b.id = pr.business_id
     JOIN receivables r ON r.id = pr.receivable_id
     WHERE pr.reference = $1`,
    [publicReference],
  );
  const row = res.rows[0];
  if (!row) throw new NotFoundError('Payment request not found');

  const isExpired =
    row.status === 'expired' ||
    (row.status === 'awaiting_payment' && new Date(row.expires_at).getTime() <= Date.now());

  // For open NGN (cNGN) checkout links, also offer live USDT payment equivalent via Textile FX v2
  let alternatePaymentOption: {
    tokenSymbol: SupportedTokenSymbol;
    tokenContract: Address;
    tokenDecimals: number;
    tokenAmountRaw: string;
    tokenAmountFormatted: string;
    note: string;
  } | null = null;

  if (!isExpired && row.status === 'awaiting_payment' && row.token_symbol === 'cNGN') {
    try {
      const usdtCfg = getTokenConfig('USDT');
      const cngnCfg = getTokenConfig('cNGN');
      const preview = await textileFxClient.previewQuote({
        sellToken: usdtCfg.contractAddress,
        buyToken: cngnCfg.contractAddress,
        buyAmount: String(row.token_amount_raw),
      });
      // Add 0.3% live rate buffer so post-collection conversion lands >= full NGN invoice
      const baseRaw = BigInt(preview.data.sellAmount);
      const bufferedRaw = (baseRaw * 1003n) / 1000n;
      alternatePaymentOption = {
        tokenSymbol: 'USDT',
        tokenContract: usdtCfg.contractAddress,
        tokenDecimals: usdtCfg.decimals,
        tokenAmountRaw: bufferedRaw.toString(),
        tokenAmountFormatted: formatUnitsToDecimal(bufferedRaw, usdtCfg.decimals),
        note: 'Pay in USDT on Celo at the live Textile FX rate. Settles straight to the business treasury.',
      };
    } catch {
      // If invoice is below Textile FX minimum trade (~1 USD₮), gracefully keep primary cNGN option only
      alternatePaymentOption = null;
    }
  }

  return {
    reference: row.reference,
    businessName: row.business_name,
    invoiceReference: row.invoice_reference,
    description: row.obligation_description,
    denomination: row.denomination,
    tokenSymbol: row.token_symbol,
    tokenContract: row.token_contract,
    tokenDecimals: row.token_decimals,
    tokenAmountRaw: String(row.token_amount_raw),
    tokenAmountFormatted: formatUnitsToDecimal(String(row.token_amount_raw), Number(row.token_decimals)),
    chainId: row.chain_id,
    networkName: 'Celo Mainnet',
    recipientWallet: row.recipient_wallet,
    expiresAt: row.expires_at,
    status: isExpired ? 'expired' : row.status,
    alternatePaymentOption,
    note: `Crypto stablecoin payment on Celo (${row.token_symbol}). Send exact token on Celo Mainnet to the listed business treasury wallet.`,
  };
}

/**
 * Submit & independently verify a Celo transaction hash against a payment request.
 * - NEVER marks paid without independent Celo RPC verification
 * - Enforces replay protection via UNIQUE(chain_id, tx_hash, log_index)
 * - Handles partial payments, overpayments, expired-link payments, and reverted transactions safely
 */
export async function submitAndVerifyPaymentTransaction(params: {
  publicReference: string;
  txHash: Hex;
  paidAsset?: SupportedTokenSymbol;
}) {
  const env = getEnv();
  const prRes = await query(
    `SELECT pr.*, r.outstanding_amount_minor, r.original_amount_minor, r.status AS receivable_status
     FROM payment_requests pr
     JOIN receivables r ON r.id = pr.receivable_id
     WHERE pr.reference = $1`,
    [params.publicReference],
  );
  const pr = prRes.rows[0];
  if (!pr) throw new NotFoundError('Payment request not found');

  const businessId = pr.business_id as string;
  const receivableId = pr.receivable_id as string;
  const paymentRequestId = pr.id as string;
  const normalizedTxHash = params.txHash.toLowerCase() as Hex;

  // Replay check BEFORE RPC work: has this exact tx already been recorded?
  const prior = await query(
    `SELECT * FROM payments WHERE chain_id = $1 AND LOWER(tx_hash) = $2`,
    [pr.chain_id, normalizedTxHash],
  );
  if (prior.rows[0]) {
    if (prior.rows[0].payment_request_id === paymentRequestId) {
      return {
        idempotentReplay: true,
        payment: prior.rows[0],
        message: 'Transaction was already verified and reconciled once.',
      };
    }
    throw new ConflictError(
      'This on-chain transaction hash has already been reconciled against another payment request.',
    );
  }

  // Determine expected token contract (primary asset, or cross-asset USDT on an NGN/cNGN invoice)
  const isCrossAssetUsdt = params.paidAsset === 'USDT' && pr.token_symbol === 'cNGN';
  const actualTokenCfg = isCrossAssetUsdt
    ? getTokenConfig('USDT')
    : getTokenConfig(pr.token_symbol as SupportedTokenSymbol);

  // Independent on-chain verification against Celo RPC
  let verification = await verifyErc20PaymentOnChain({
    txHash: normalizedTxHash,
    expectedRecipient: pr.recipient_wallet as Address,
    expectedTokenContract: actualTokenCfg.contractAddress,
  });

  // If debtor sent USDT on a cNGN invoice without specifying paidAsset, detect it safely too
  let settledAsCrossAssetUsdt = isCrossAssetUsdt;
  if (
    !verification.ok &&
    verification.reason === 'no_matching_transfer_log' &&
    !params.paidAsset &&
    pr.token_symbol === 'cNGN'
  ) {
    const usdtCfg = getTokenConfig('USDT');
    const altCheck = await verifyErc20PaymentOnChain({
      txHash: normalizedTxHash,
      expectedRecipient: pr.recipient_wallet as Address,
      expectedTokenContract: usdtCfg.contractAddress,
    });
    if (altCheck.ok) {
      verification = altCheck;
      settledAsCrossAssetUsdt = true;
    }
  }

  if (!verification.ok) {
    if (verification.reason === 'tx_not_found' || verification.reason === 'insufficient_confirmations') {
      await query(
        `UPDATE payment_requests SET status = 'confirming', updated_at = NOW()
         WHERE id = $1 AND status = 'awaiting_payment'`,
        [paymentRequestId],
      );
      return {
        idempotentReplay: false,
        verified: false,
        status: 'confirming',
        reason: verification.reason,
        message: verification.message,
      };
    }

    // Reverted or mismatched token/recipient -> record reconciliation exception, NEVER credit ledger
    const exceptionType =
      verification.reason === 'tx_reverted' ? 'reverted_tx' : 'unexpected_token';
    await query(
      `INSERT INTO reconciliation_exceptions (
        business_id, receivable_id, payment_request_id, exception_type, details_json
      ) VALUES ($1, $2, $3, $4, $5)`,
      [
        businessId,
        receivableId,
        paymentRequestId,
        exceptionType,
        JSON.stringify({
          txHash: normalizedTxHash,
          reason: verification.reason,
          message: verification.message,
          observedTransfers: verification.observedTransfers ?? [],
        }),
      ],
    );

    await recordAuditEvent({
      businessId,
      actorType: 'system',
      actorId: 'payment_verifier',
      eventType: 'payment.verification_failed',
      entityType: 'payment_request',
      entityId: paymentRequestId,
      reason: verification.message,
      metadata: { txHash: normalizedTxHash, reason: verification.reason },
    });

    return {
      idempotentReplay: false,
      verified: false,
      status: 'under_review',
      reason: verification.reason,
      message: verification.message,
    };
  }

  const { transfer } = verification;
  const settledTokenSymbol: SupportedTokenSymbol = settledAsCrossAssetUsdt
    ? 'USDT'
    : (pr.token_symbol as SupportedTokenSymbol);
  const settledTokenCfg = getTokenConfig(settledTokenSymbol);
  const tokenDecimals = settledTokenCfg.decimals;
  const denomination = pr.denomination as SupportedDenomination;
  const minorDecimals = DENOMINATIONS[denomination].minorDecimals;

  let receivedMinor: bigint;
  if (settledAsCrossAssetUsdt) {
    // Convert actual verified USDT on-chain amount into its NGN minor-unit value using live Textile FX v2
    const cngnCfg = getTokenConfig('cNGN');
    const fxPreview = await textileFxClient.previewQuote({
      sellToken: settledTokenCfg.contractAddress,
      buyToken: cngnCfg.contractAddress,
      sellAmount: transfer.amountRaw.toString(),
    });
    const equivalentCngnRaw = BigInt(fxPreview.data.buyAmount);
    receivedMinor = tokenRawToMinorUnits(equivalentCngnRaw, cngnCfg.decimals, minorDecimals).minorUnits;
    // If live FX puts the verified USDT payment within 1% of the full receivable balance, treat as exact settlement
    const expectedMinor = BigInt(pr.amount_minor);
    if (receivedMinor >= (expectedMinor * 99n) / 100n && receivedMinor <= (expectedMinor * 1015n) / 1000n) {
      receivedMinor = expectedMinor;
    }
  } else {
    receivedMinor = tokenRawToMinorUnits(transfer.amountRaw, tokenDecimals, minorDecimals).minorUnits;
  }
  const amountNormalised = formatUnitsToDecimal(transfer.amountRaw, tokenDecimals);

  const isExpired =
    pr.status === 'expired' || new Date(pr.expires_at).getTime() <= Date.now();

  const settledResult = await withTransaction(async (client) => {
    // Lock receivable row to prevent concurrent race conditions
    const lockedRecv = await client.query(
      `SELECT * FROM receivables WHERE id = $1 AND business_id = $2 FOR UPDATE`,
      [receivableId, businessId],
    );
    const currentRecv = lockedRecv.rows[0]!;
    const currentOutstanding = BigInt(currentRecv.outstanding_amount_minor);

    // Determine payment outcome
    let paymentStatus: 'paid' | 'partially_paid' | 'under_review' = 'paid';
    let newOutstanding = currentOutstanding - receivedMinor;
    let newReceivableStatus = currentRecv.status as string;
    let exceptionToLog: { type: string; details: Record<string, unknown> } | null = null;

    if (isExpired) {
      // Preserve incoming funds and flag for manual reconciliation; do not silently apply to another receivable
      paymentStatus = 'under_review';
      newOutstanding = currentOutstanding;
      exceptionToLog = {
        type: 'expired_link_payment',
        details: {
          txHash: normalizedTxHash,
          amountRaw: transfer.amountRaw.toString(),
          expiresAt: pr.expires_at,
        },
      };
    } else if (receivedMinor > currentOutstanding) {
      // Overpayment: zero out receivable, record explicit overpayment exception — never auto-refund
      paymentStatus = 'paid';
      const excessMinor = receivedMinor - currentOutstanding;
      newOutstanding = 0n;
      newReceivableStatus = 'overpaid_review';
      exceptionToLog = {
        type: 'overpayment',
        details: {
          txHash: normalizedTxHash,
          expectedMaxMinor: currentOutstanding.toString(),
          receivedMinor: receivedMinor.toString(),
          excessMinor: excessMinor.toString(),
        },
      };
    } else if (receivedMinor < currentOutstanding) {
      paymentStatus = 'partially_paid';
      newReceivableStatus = 'partially_paid';
    } else {
      paymentStatus = 'paid';
      newOutstanding = 0n;
      newReceivableStatus = 'paid';
    }

    // Insert verified payment (hard UNIQUE constraint on (chain_id, tx_hash, log_index))
    const payRes = await client.query(
      `INSERT INTO payments (
        business_id, receivable_id, payment_request_id, chain_id, tx_hash, log_index,
        token_contract, token_symbol, from_address, to_address,
        amount_raw, amount_normalised, token_decimals, block_number, status, verified_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NOW())
      RETURNING *`,
      [
        businessId,
        receivableId,
        paymentRequestId,
        pr.chain_id,
        normalizedTxHash,
        transfer.logIndex,
        transfer.tokenContract,
        settledTokenSymbol,
        transfer.from,
        transfer.to,
        transfer.amountRaw.toString(),
        amountNormalised,
        tokenDecimals,
        transfer.blockNumber.toString(),
        paymentStatus,
      ],
    );
    const payment = payRes.rows[0]!;

    // Append-only ledger credit (always credited in the ACTUAL settled token on-chain!)
    const ledgerIdemKey = `collection:${pr.chain_id}:${normalizedTxHash}:${transfer.logIndex}`;
    await client.query(
      `INSERT INTO ledger_entries (
        business_id, event_type, asset, amount_raw, amount_normalised,
        direction, reference_type, reference_id, chain_id, tx_hash, idempotency_key
      )
      VALUES ($1, 'collection_credit', $2, $3, $4, 'credit', 'payment', $5, $6, $7, $8)
      ON CONFLICT (idempotency_key) DO NOTHING`,
      [
        businessId,
        settledTokenSymbol,
        transfer.amountRaw.toString(),
        amountNormalised,
        payment.id,
        pr.chain_id,
        normalizedTxHash,
        ledgerIdemKey,
      ],
    );

    // Update payment request status
    const prNextStatus = isExpired ? 'under_review' : paymentStatus;
    await client.query(
      `UPDATE payment_requests SET status = $1, updated_at = NOW() WHERE id = $2`,
      [prNextStatus, paymentRequestId],
    );

    // Update receivable balance (only if not expired-under-review)
    if (!isExpired) {
      await client.query(
        `UPDATE receivables
         SET outstanding_amount_minor = $1,
             status = $2,
             updated_at = NOW()
         WHERE id = $3 AND business_id = $4`,
        [newOutstanding.toString(), newReceivableStatus, receivableId, businessId],
      );
    }

    if (exceptionToLog) {
      await client.query(
        `INSERT INTO reconciliation_exceptions (
          business_id, receivable_id, payment_request_id, payment_id, exception_type, details_json
        ) VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          businessId,
          receivableId,
          paymentRequestId,
          payment.id,
          exceptionToLog.type,
          JSON.stringify(exceptionToLog.details),
        ],
      );
    }

    await recordAuditEvent(
      {
        businessId,
        actorType: 'system',
        actorId: 'payment_verifier',
        eventType: 'payment.verified',
        entityType: 'payment',
        entityId: payment.id,
        reason: `Independently verified ${amountNormalised} ${pr.token_symbol} payment on Celo block ${transfer.blockNumber.toString()}`,
        metadata: {
          txHash: normalizedTxHash,
          explorerUrl: `${env.CELO_EXPLORER_URL}/tx/${normalizedTxHash}`,
          logIndex: transfer.logIndex,
          confirmations: transfer.confirmations,
          paymentStatus,
          newOutstandingMinor: newOutstanding.toString(),
        },
      },
      client,
    );

    await createNotification(
      {
        businessId,
        type: exceptionToLog ? 'payment_exception' : 'payment_verified',
        payload: {
          paymentId: payment.id,
          receivableId,
          tokenSymbol: pr.token_symbol,
          amount: amountNormalised,
          txHash: normalizedTxHash,
          status: paymentStatus,
          exception: exceptionToLog?.type ?? null,
        },
      },
      client,
    );

    return {
      idempotentReplay: false,
      verified: true,
      payment,
      receivable: {
        id: receivableId,
        outstandingAmountMinor: newOutstanding.toString(),
        status: newReceivableStatus,
      },
      exception: exceptionToLog,
      explorerUrl: `${env.CELO_EXPLORER_URL}/tx/${normalizedTxHash}`,
    };
  });

  // Decoupled post-collection auto-conversion: if debtor paid USDT on a cNGN invoice and owner enabled autoConvertOnCollection,
  // attempt Textile FX v2 swap to cNGN — never affects the already-verified paid status if conversion cannot execute!
  if (settledAsCrossAssetUsdt && !isExpired && settledResult.verified) {
    try {
      const convPolicy = await getActivePolicy<TreasuryConversionPolicyConfig>(
        businessId,
        'treasury_conversion',
      );
      if (convPolicy.config.enabled && convPolicy.config.autoConvertOnCollection) {
        const firmQuote = await quoteTreasuryConversion({
          businessId,
          actorId: 'veyra_agent',
          actorType: 'agent',
          sourceAsset: 'USDT',
          destinationAsset: 'cNGN',
          sourceAmountDecimal: amountNormalised,
          firm: true,
          sourcePaymentId: String(settledResult.payment.id),
        });
        if (firmQuote.mode === 'firm_quote' && 'conversion' in firmQuote && firmQuote.conversion?.id) {
          await executeTreasuryConversion({
            businessId,
            conversionId: String(firmQuote.conversion.id),
            actorId: 'veyra_agent',
            actorType: 'agent',
          });
        }
      }
    } catch {
      // Intentionally decoupled: collected USDT remains safely credited in business treasury for manual/chat conversion
    }
  }

  return settledResult;
}

export async function listBusinessPayments(businessId: string) {
  const res = await query(
    `SELECT p.*, pr.reference AS payment_request_reference, d.display_name AS debtor_name
     FROM payments p
     LEFT JOIN payment_requests pr ON pr.id = p.payment_request_id
     LEFT JOIN receivables r ON r.id = p.receivable_id
     LEFT JOIN debtors d ON d.id = r.debtor_id
     WHERE p.business_id = $1
     ORDER BY p.created_at DESC`,
    [businessId],
  );
  return res.rows;
}
