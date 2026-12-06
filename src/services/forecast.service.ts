import type { Address } from 'viem';
import { query } from '../db/pool.js';
import { DENOMINATIONS, type SupportedDenomination } from '../config/assets.js';
import { getOnChainTokenBalance } from '../integrations/celo/client.js';
import { toIsoDate } from '../lib/date.js';
import { formatUnitsToDecimal, tokenRawToMinorUnits } from '../lib/money.js';
import { getBusinessWallet } from './wallet.service.js';

export type ForecastHorizon = 'today' | '7d' | '30d' | '90d';
export type ForecastScenario = 'conservative' | 'expected' | 'optimistic';

const HORIZON_DAYS: Record<ForecastHorizon, number> = {
  today: 0,
  '7d': 7,
  '30d': 30,
  '90d': 90,
};

// Transparent deterministic collection-rate assumptions (in basis points, 10000 = 100%)
const SCENARIO_MULTIPLIERS_BPS: Record<
  ForecastScenario,
  { currentDueBps: number; promisedBps: number; overdueBps: number }
> = {
  conservative: { currentDueBps: 7000, promisedBps: 5000, overdueBps: 2500 },
  expected: { currentDueBps: 8500, promisedBps: 7000, overdueBps: 4500 },
  optimistic: { currentDueBps: 9500, promisedBps: 8500, overdueBps: 6500 },
};

/**
 * Deterministic cash-flow briefing & forecast (Decision 04 & Section 17).
 * Strictly separates:
 * - Verified on-chain treasury balances
 * - Unpaid contractual receivables (never double-counted with verified payments!)
 * - Promised inflows (shown separately, NEVER treated as cash)
 * - Pending incoming transactions & pending conversions
 * - Recorded business obligations/outflows
 */
export async function getCashflowBriefing(
  businessId: string,
  opts?: { horizon?: ForecastHorizon; scenario?: ForecastScenario },
) {
  const horizon = opts?.horizon ?? '30d';
  const scenario = opts?.scenario ?? 'expected';
  const horizonDays = HORIZON_DAYS[horizon];
  const cutoffDate = new Date(Date.now() + horizonDays * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const [bizRes, wallet, recvRes, oblRes, pendingPrRes, pendingConvRes, paidHistoryRes] =
    await Promise.all([
      query('SELECT name, operating_denomination, agent_paused, status FROM businesses WHERE id = $1', [
        businessId,
      ]),
      getBusinessWallet(businessId),
      query(
        `SELECT id, original_amount_minor, outstanding_amount_minor, denomination, due_date,
                status, promised_payment_date
         FROM receivables
         WHERE business_id = $1 AND status NOT IN ('cancelled', 'draft')`,
        [businessId],
      ),
      query(
        `SELECT id, description, amount_minor, denomination, due_date, status
         FROM obligations
         WHERE business_id = $1 AND status = 'scheduled' AND due_date <= $2::date`,
        [businessId, cutoffDate],
      ),
      query(
        `SELECT id, reference, amount_minor, denomination, token_symbol, status
         FROM payment_requests
         WHERE business_id = $1 AND status IN ('submitted', 'confirming')`,
        [businessId],
      ),
      query(
        `SELECT id, source_asset, destination_asset, source_amount_raw, quoted_output_raw, status
         FROM conversions
         WHERE business_id = $1 AND status IN ('quoted', 'awaiting_execution', 'submitted', 'confirming')`,
        [businessId],
      ),
      query<{ paid_count: number }>(
        `SELECT COUNT(*)::int AS paid_count FROM payments WHERE business_id = $1 AND status = 'paid'`,
        [businessId],
      ),
    ]);

  const biz = bizRes.rows[0]!;
  const denom = biz.operating_denomination as SupportedDenomination;
  const minorDecimals = DENOMINATIONS[denom].minorDecimals;

  // 1. Live verified on-chain treasury balance (authoritative)
  let verifiedCngnMinor = 0n;
  let verifiedUsdtMinor = 0n;
  let verifiedCngnFormatted = '0.000000';
  let verifiedUsdtFormatted = '0.000000';

  if (wallet) {
    const [cngn, usdt] = await Promise.all([
      getOnChainTokenBalance(wallet.wallet_address as Address, 'cNGN'),
      getOnChainTokenBalance(wallet.wallet_address as Address, 'USDT'),
    ]);
    verifiedCngnFormatted = cngn.balanceFormatted;
    verifiedUsdtFormatted = usdt.balanceFormatted;
    verifiedCngnMinor = tokenRawToMinorUnits(cngn.balanceRaw, cngn.decimals, 2).minorUnits;
    verifiedUsdtMinor = tokenRawToMinorUnits(usdt.balanceRaw, usdt.decimals, 2).minorUnits;
  }

  const verifiedOperatingMinor = denom === 'NGN' ? verifiedCngnMinor : verifiedUsdtMinor;

  // 2. Partition receivables strictly (zero double-counting with paid amounts!)
  let totalOutstandingMinor = 0n;
  let overdueOutstandingMinor = 0n;
  let currentDueInHorizonMinor = 0n;
  let promisedInHorizonMinor = 0n;
  let disputedMinor = 0n;
  const todayStr = new Date().toISOString().slice(0, 10);

  for (const r of recvRes.rows) {
    if (r.denomination !== denom) continue;
    const outstanding = BigInt(r.outstanding_amount_minor);
    if (outstanding <= 0n || r.status === 'paid') continue;

    totalOutstandingMinor += outstanding;
    if (r.status === 'disputed') {
      disputedMinor += outstanding;
      continue;
    }

    const dueStr = toIsoDate(r.due_date);
    const promisedStr = r.promised_payment_date ? toIsoDate(r.promised_payment_date) : null;

    if (promisedStr && promisedStr <= cutoffDate) {
      promisedInHorizonMinor += outstanding;
    } else if (dueStr < todayStr) {
      overdueOutstandingMinor += outstanding;
    } else if (dueStr <= cutoffDate) {
      currentDueInHorizonMinor += outstanding;
    }
  }

  // 3. Recorded obligations/outflows in horizon
  let recordedObligationsMinor = 0n;
  for (const o of oblRes.rows) {
    if (o.denomination === denom) {
      recordedObligationsMinor += BigInt(o.amount_minor);
    }
  }

  // 4. Deterministic scenario estimate
  const mult = SCENARIO_MULTIPLIERS_BPS[scenario];
  const estimatedInflowsMinor =
    (currentDueInHorizonMinor * BigInt(mult.currentDueBps)) / 10000n +
    (promisedInHorizonMinor * BigInt(mult.promisedBps)) / 10000n +
    (overdueOutstandingMinor * BigInt(mult.overdueBps)) / 10000n;

  const estimatedNetPositionMinor =
    verifiedOperatingMinor + estimatedInflowsMinor - recordedObligationsMinor;

  const historicalPaidCount = paidHistoryRes.rows[0]?.paid_count ?? 0;
  const confidenceLabel =
    historicalPaidCount >= 10
      ? 'moderate_evidence'
      : historicalPaidCount >= 3
        ? 'limited_history_estimate'
        : 'low_history_rule_based_estimate';

  return {
    businessName: biz.name,
    operatingDenomination: denom,
    asOf: new Date().toISOString(),
    horizon,
    scenario,
    confidenceLabel,
    caveat:
      historicalPaidCount < 3
        ? 'This business has limited verified collection history; forecast relies on due dates, recorded promises, and conservative rule-based assumptions. Promises are NOT verified cash.'
        : 'Forecast combines verified on-chain treasury balances with deterministic collection estimates. Promises and unpaid receivables are estimates, not guaranteed cash.',
    verifiedTreasuryBalances: {
      walletProvisioned: Boolean(wallet),
      walletAddress: wallet?.wallet_address ?? null,
      cNGN: verifiedCngnFormatted,
      USDT: verifiedUsdtFormatted,
      operatingAssetVerified: formatUnitsToDecimal(verifiedOperatingMinor, minorDecimals),
    },
    receivablesSummary: {
      totalUnpaidOutstanding: formatUnitsToDecimal(totalOutstandingMinor, minorDecimals),
      overdueUnpaid: formatUnitsToDecimal(overdueOutstandingMinor, minorDecimals),
      dueWithinHorizon: formatUnitsToDecimal(currentDueInHorizonMinor, minorDecimals),
      promisedInflowsSeparate: formatUnitsToDecimal(promisedInHorizonMinor, minorDecimals),
      disputedExcludedFromForecast: formatUnitsToDecimal(disputedMinor, minorDecimals),
    },
    pendingPipeline: {
      pendingIncomingTransactions: pendingPrRes.rows,
      pendingConversions: pendingConvRes.rows,
    },
    recordedObligationsInHorizon: formatUnitsToDecimal(recordedObligationsMinor, minorDecimals),
    forecastEstimate: {
      estimatedInflows: formatUnitsToDecimal(estimatedInflowsMinor, minorDecimals),
      estimatedNetPosition: formatUnitsToDecimal(estimatedNetPositionMinor, minorDecimals),
      assumptions: {
        currentDueCollectionRatePercent: mult.currentDueBps / 100,
        promisedCollectionRatePercent: mult.promisedBps / 100,
        overdueCollectionRatePercent: mult.overdueBps / 100,
        disputedAssumedPercent: 0,
      },
    },
  };
}

export async function createObligation(params: {
  businessId: string;
  description: string;
  amountMinor: bigint;
  denomination: SupportedDenomination;
  dueDate: string;
}) {
  const res = await query(
    `INSERT INTO obligations (business_id, description, amount_minor, denomination, due_date)
     VALUES ($1, $2, $3, $4, $5::date)
     RETURNING *`,
    [params.businessId, params.description.trim(), params.amountMinor.toString(), params.denomination, params.dueDate],
  );
  return res.rows[0]!;
}
