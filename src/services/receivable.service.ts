import { parse } from 'csv-parse/sync';
import { query, withTransaction } from '../db/pool.js';
import {
  assertMatchingSettlementAsset,
  DENOMINATIONS,
  type SupportedDenomination,
  type SupportedTokenSymbol,
} from '../config/assets.js';
import { normalizePhoneNumber } from '../lib/crypto.js';
import { toIsoDate } from '../lib/date.js';
import { formatUnitsToDecimal, parseDecimalToUnits } from '../lib/money.js';
import { NotFoundError, ValidationError } from '../lib/errors.js';
import { recordAuditEvent } from './audit.service.js';

export interface CreateReceivableInput {
  businessId: string;
  actorUserId?: string;
  actorType?: 'owner' | 'operator' | 'agent';
  debtorName: string;
  amount: string; // decimal string e.g. "850000" or "850000.50"
  denomination: SupportedDenomination;
  dueDate: string; // YYYY-MM-DD
  preferredSettlementAsset?: SupportedTokenSymbol;
  contactChannel: 'whatsapp' | 'email' | 'sms';
  contactValue: string;
  externalReference?: string;
  description?: string;
  notes?: string;
}

export interface PrioritySignal {
  receivableId: string;
  debtorName: string;
  outstandingMinor: string;
  outstandingFormatted: string;
  denomination: SupportedDenomination;
  dueDate: string;
  daysOverdue: number;
  status: string;
  priorityScore: number;
  priorityTier: 'critical' | 'high' | 'medium' | 'low';
  explainableFactors: string[];
}

export function validateReceivableInput(input: CreateReceivableInput): {
  amountMinor: bigint;
  settlementAsset: SupportedTokenSymbol;
  normalizedContact: string;
} {
  if (!input.debtorName || input.debtorName.trim().length < 2) {
    throw new ValidationError('Debtor name is required');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate)) {
    throw new ValidationError('Due date must be in YYYY-MM-DD format');
  }
  if (!input.contactValue || input.contactValue.trim().length < 3) {
    throw new ValidationError(`Contact information for channel "${input.contactChannel}" is required`);
  }

  const denomCfg = DENOMINATIONS[input.denomination];
  const amountMinor = parseDecimalToUnits(input.amount, denomCfg.minorDecimals);
  if (amountMinor <= 0n) {
    throw new ValidationError('Receivable amount must be greater than zero');
  }

  const settlementAsset = input.preferredSettlementAsset ?? denomCfg.defaultSettlementAsset;
  assertMatchingSettlementAsset(input.denomination, settlementAsset);

  const normalizedContact =
    input.contactChannel === 'email'
      ? input.contactValue.trim().toLowerCase()
      : normalizePhoneNumber(input.contactValue);

  if (input.contactChannel !== 'email' && normalizedContact.length < 8) {
    throw new ValidationError('Phone/WhatsApp contact must be a valid international number (e.g. 2348012345678)');
  }

  return { amountMinor, settlementAsset, normalizedContact };
}

export async function checkReceivableDuplicates(params: {
  businessId: string;
  debtorName: string;
  amountMinor: bigint;
  denomination: SupportedDenomination;
  dueDate: string;
  externalReference?: string;
}) {
  const res = await query(
    `SELECT r.id, r.external_reference, r.original_amount_minor, r.denomination, r.due_date, r.status,
            d.display_name AS debtor_name
     FROM receivables r
     JOIN debtors d ON d.id = r.debtor_id
     WHERE r.business_id = $1
       AND r.status NOT IN ('cancelled')
       AND (
         ($2::text IS NOT NULL AND r.external_reference = $2)
         OR (
           LOWER(d.display_name) = LOWER($3)
           AND r.original_amount_minor = $4
           AND r.denomination = $5
           AND r.due_date = $6::date
         )
       )
     LIMIT 5`,
    [
      params.businessId,
      params.externalReference?.trim() || null,
      params.debtorName.trim(),
      params.amountMinor.toString(),
      params.denomination,
      params.dueDate,
    ],
  );
  return res.rows;
}

export async function createReceivable(input: CreateReceivableInput) {
  const { amountMinor, settlementAsset, normalizedContact } = validateReceivableInput(input);

  const todayStr = new Date().toISOString().slice(0, 10);
  const initialStatus = input.dueDate < todayStr ? 'overdue' : 'open';

  return withTransaction(async (client) => {
    // Upsert business-scoped debtor
    let debtorRes =
      input.contactChannel === 'email'
        ? await client.query(
            `SELECT * FROM debtors WHERE business_id = $1 AND LOWER(email) = LOWER($2) LIMIT 1`,
            [input.businessId, normalizedContact],
          )
        : await client.query(
            `SELECT * FROM debtors WHERE business_id = $1 AND phone = $2 LIMIT 1`,
            [input.businessId, normalizedContact],
          );

    if (debtorRes.rowCount === 0) {
      debtorRes = await client.query(
        `SELECT * FROM debtors WHERE business_id = $1 AND LOWER(display_name) = LOWER($2) LIMIT 1`,
        [input.businessId, input.debtorName.trim()],
      );
    }

    let debtorId: string;
    if (debtorRes.rows[0]) {
      debtorId = debtorRes.rows[0].id as string;
      // Fill missing contact details without overwriting opt-out
      await client.query(
        `UPDATE debtors
         SET email = COALESCE(email, $1),
             phone = COALESCE(phone, $2),
             preferred_channel = COALESCE(preferred_channel, $3),
             updated_at = NOW()
         WHERE id = $4 AND business_id = $5`,
        [
          input.contactChannel === 'email' ? normalizedContact : null,
          input.contactChannel !== 'email' ? normalizedContact : null,
          input.contactChannel,
          debtorId,
          input.businessId,
        ],
      );
    } else {
      const insertedDebtor = await client.query(
        `INSERT INTO debtors (business_id, display_name, email, phone, preferred_channel)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [
          input.businessId,
          input.debtorName.trim(),
          input.contactChannel === 'email' ? normalizedContact : null,
          input.contactChannel !== 'email' ? normalizedContact : null,
          input.contactChannel,
        ],
      );
      debtorId = insertedDebtor.rows[0]!.id as string;
    }

    const recvRes = await client.query(
      `INSERT INTO receivables (
        business_id, debtor_id, external_reference, description,
        original_amount_minor, outstanding_amount_minor, denomination,
        due_date, preferred_settlement_asset, status, notes, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $5, $6, $7::date, $8, $9, $10, $11)
      RETURNING *`,
      [
        input.businessId,
        debtorId,
        input.externalReference?.trim() || null,
        input.description?.trim() ?? '',
        amountMinor.toString(),
        input.denomination,
        input.dueDate,
        settlementAsset,
        initialStatus,
        input.notes?.trim() || null,
        input.actorUserId ?? null,
      ],
    );
    const receivable = recvRes.rows[0]!;

    await client.query(
      `INSERT INTO receivable_contacts (business_id, receivable_id, channel, contact_value)
       VALUES ($1, $2, $3, $4)`,
      [input.businessId, receivable.id, input.contactChannel, normalizedContact],
    );

    await recordAuditEvent(
      {
        businessId: input.businessId,
        actorType: input.actorType ?? 'owner',
        actorId: input.actorUserId ?? 'agent',
        eventType: 'receivable.created',
        entityType: 'receivable',
        entityId: receivable.id,
        reason: `Created receivable for ${input.debtorName.trim()} (${input.denomination} ${formatUnitsToDecimal(amountMinor, DENOMINATIONS[input.denomination].minorDecimals)})`,
        metadata: {
          debtorId,
          amountMinor: amountMinor.toString(),
          denomination: input.denomination,
          settlementAsset,
          dueDate: input.dueDate,
        },
      },
      client,
    );

    return {
      ...receivable,
      debtor_name: input.debtorName.trim(),
      contact_channel: input.contactChannel,
      contact_value: normalizedContact,
    };
  });
}

export async function listReceivables(
  businessId: string,
  filters?: { status?: string; overdueOnly?: boolean },
) {
  const conditions = ['r.business_id = $1'];
  const params: unknown[] = [businessId];

  if (filters?.status) {
    params.push(filters.status);
    conditions.push(`r.status = $${params.length}`);
  }
  if (filters?.overdueOnly) {
    conditions.push(`(r.status = 'overdue' OR (r.due_date < CURRENT_DATE AND r.outstanding_amount_minor > 0 AND r.status NOT IN ('paid', 'cancelled')))`);
  }

  const res = await query(
    `SELECT r.*, d.display_name AS debtor_name, d.phone AS debtor_phone, d.email AS debtor_email,
            d.preferred_channel AS debtor_preferred_channel, d.communication_consent_status
     FROM receivables r
     JOIN debtors d ON d.id = r.debtor_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY r.due_date ASC, r.created_at DESC`,
    params,
  );
  return res.rows;
}

export async function getReceivableDetail(businessId: string, receivableId: string) {
  const res = await query(
    `SELECT r.*, d.display_name AS debtor_name, d.phone AS debtor_phone, d.email AS debtor_email,
            d.preferred_channel AS debtor_preferred_channel, d.communication_consent_status
     FROM receivables r
     JOIN debtors d ON d.id = r.debtor_id
     WHERE r.id = $1 AND r.business_id = $2`,
    [receivableId, businessId],
  );
  if (!res.rows[0]) throw new NotFoundError('Receivable not found');

  const [paymentRequests, payments, messages, arrangements, audit] = await Promise.all([
    query(
      `SELECT * FROM payment_requests WHERE business_id = $1 AND receivable_id = $2 ORDER BY created_at DESC`,
      [businessId, receivableId],
    ),
    query(
      `SELECT * FROM payments WHERE business_id = $1 AND receivable_id = $2 ORDER BY created_at DESC`,
      [businessId, receivableId],
    ),
    query(
      `SELECT * FROM messages WHERE business_id = $1 AND receivable_id = $2 ORDER BY created_at DESC LIMIT 30`,
      [businessId, receivableId],
    ),
    query(
      `SELECT * FROM payment_arrangements WHERE business_id = $1 AND receivable_id = $2 ORDER BY created_at DESC`,
      [businessId, receivableId],
    ),
    query(
      `SELECT * FROM audit_events WHERE business_id = $1 AND entity_id = $2 ORDER BY created_at DESC LIMIT 30`,
      [businessId, receivableId],
    ),
  ]);

  return {
    receivable: res.rows[0],
    paymentRequests: paymentRequests.rows,
    payments: payments.rows,
    messages: messages.rows,
    arrangements: arrangements.rows,
    auditEvents: audit.rows,
  };
}

/**
 * Deterministic, explainable collection prioritisation (Decision 04).
 * Never treats score as an uncalibrated probability; always lists concrete signals.
 */
export async function calculateCollectionPriorities(businessId: string): Promise<PrioritySignal[]> {
  const res = await query(
    `SELECT r.*, d.display_name AS debtor_name,
            (SELECT COUNT(*)::int FROM payments p WHERE p.receivable_id = r.id AND p.status IN ('paid', 'partially_paid')) AS payment_count,
            (SELECT COUNT(*)::int FROM messages m WHERE m.receivable_id = r.id AND m.direction = 'inbound') AS debtor_reply_count
     FROM receivables r
     JOIN debtors d ON d.id = r.debtor_id
     WHERE r.business_id = $1
       AND r.outstanding_amount_minor > 0
       AND r.status NOT IN ('paid', 'cancelled', 'draft')`,
    [businessId],
  );

  const now = Date.now();
  const signals: PrioritySignal[] = [];

  for (const row of res.rows) {
    const dueMs = new Date(row.due_date).getTime();
    const daysOverdue = Math.floor((now - dueMs) / (24 * 60 * 60 * 1000));
    const denom = row.denomination as SupportedDenomination;
    const outstandingMinor = BigInt(row.outstanding_amount_minor);
    const originalMinor = BigInt(row.original_amount_minor);
    const factors: string[] = [];

    if (row.priority_override !== null && row.priority_override !== undefined) {
      const overrideScore = Number(row.priority_override);
      factors.push(`Owner manually set priority override (${overrideScore})`);
      signals.push({
        receivableId: row.id,
        debtorName: row.debtor_name,
        outstandingMinor: outstandingMinor.toString(),
        outstandingFormatted: formatUnitsToDecimal(outstandingMinor, DENOMINATIONS[denom].minorDecimals),
        denomination: denom,
        dueDate: toIsoDate(row.due_date),
        daysOverdue,
        status: row.status,
        priorityScore: overrideScore,
        priorityTier: scoreToTier(overrideScore),
        explainableFactors: factors,
      });
      continue;
    }

    let score = 20;

    // 1. Disputed receivables are paused for automated outreach -> surface for owner review, not aggressive chasing
    if (row.status === 'disputed') {
      score = 15;
      factors.push('Disputed: automated follow-up paused; requires owner resolution');
    } else {
      // 2. Urgency / days overdue (peaks around 1-30 days overdue where recoverability is high, tapers for stale debt)
      if (daysOverdue > 0 && daysOverdue <= 14) {
        score += 30;
        factors.push(`Recently overdue (${daysOverdue}d): high recovery window`);
      } else if (daysOverdue > 14 && daysOverdue <= 45) {
        score += 25;
        factors.push(`Overdue (${daysOverdue}d): escalating risk`);
      } else if (daysOverdue > 45) {
        score += 18;
        factors.push(`Long overdue (${daysOverdue}d): elevated non-recovery risk`);
      } else if (daysOverdue >= -3) {
        score += 15;
        factors.push(`Due within ${Math.abs(daysOverdue)} day(s)`);
      }

      // 3. Missed promises signal
      const missed = Number(row.missed_promises_count ?? 0);
      if (missed > 0) {
        score += Math.min(missed * 10, 20);
        factors.push(`${missed} missed payment promise(s)`);
      }

      // 4. Promised payment date approaching or passed
      if (row.promised_payment_date) {
        const promisedDaysDiff = Math.floor(
          (now - new Date(row.promised_payment_date).getTime()) / (24 * 60 * 60 * 1000),
        );
        if (promisedDaysDiff > 0) {
          score += 15;
          factors.push(`Promised date (${toIsoDate(row.promised_payment_date)}) passed without verified payment`);
        } else if (promisedDaysDiff >= -2) {
          score += 10;
          factors.push(`Promised payment date is imminent (${toIsoDate(row.promised_payment_date)})`);
        }
      }

      // 5. Partial payment engagement (debtor already showed willingness to pay)
      if (outstandingMinor < originalMinor && Number(row.payment_count) > 0) {
        score += 10;
        factors.push('Partial payment already verified — active debtor engagement');
      }

      // 6. Responsive debtor bonus
      if (Number(row.debtor_reply_count) > 0) {
        score += 5;
        factors.push('Debtor has responded to outreach');
      }
    }

    score = Math.max(0, Math.min(100, score));

    signals.push({
      receivableId: row.id,
      debtorName: row.debtor_name,
      outstandingMinor: outstandingMinor.toString(),
      outstandingFormatted: formatUnitsToDecimal(outstandingMinor, DENOMINATIONS[denom].minorDecimals),
      denomination: denom,
      dueDate: toIsoDate(row.due_date),
      daysOverdue,
      status: row.status,
      priorityScore: score,
      priorityTier: scoreToTier(score),
      explainableFactors: factors.length > 0 ? factors : ['Upcoming scheduled receivable'],
    });
  }

  return signals.sort((a, b) => b.priorityScore - a.priorityScore || b.daysOverdue - a.daysOverdue);
}

function scoreToTier(score: number): 'critical' | 'high' | 'medium' | 'low' {
  if (score >= 75) return 'critical';
  if (score >= 55) return 'high';
  if (score >= 35) return 'medium';
  return 'low';
}

/**
 * CSV Import Preview & Validation (Decision 01).
 * Never silently discards invalid rows; flags incomplete, invalid, and potential duplicates.
 */
export async function previewCsvReceivablesImport(businessId: string, csvContent: string) {
  let records: Array<Record<string, string>>;
  try {
    records = parse(csvContent, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Array<Record<string, string>>;
  } catch (err) {
    throw new ValidationError(`Invalid CSV format: ${err instanceof Error ? err.message : String(err)}`);
  }

  const validRows: Array<{ rowNumber: number; normalized: CreateReceivableInput; warnings: string[] }> = [];
  const invalidRows: Array<{ rowNumber: number; raw: Record<string, string>; errors: string[] }> = [];
  const duplicateRows: Array<{ rowNumber: number; raw: Record<string, string>; matches: unknown[] }> = [];

  for (let i = 0; i < records.length; i++) {
    const raw = records[i]!;
    const rowNumber = i + 2; // 1-based + header row
    const errors: string[] = [];

    const debtorName = raw.debtor_name ?? raw.debtor ?? raw.customer ?? '';
    const amount = raw.amount ?? '';
    const denominationRaw = (raw.denomination ?? raw.currency ?? '').toUpperCase();
    const dueDate = raw.due_date ?? '';
    const channelRaw = (raw.contact_channel ?? raw.channel ?? 'whatsapp').toLowerCase();
    const contactValue = raw.contact_value ?? raw.whatsapp ?? raw.phone ?? raw.email ?? '';
    const settlementRaw = (raw.preferred_settlement_asset ?? raw.settlement_asset ?? '').trim();

    if (!debtorName) errors.push('Missing debtor_name');
    if (!amount) errors.push('Missing amount');
    if (denominationRaw !== 'NGN' && denominationRaw !== 'USD') {
      errors.push(`Unsupported denomination "${denominationRaw}" (expected NGN or USD)`);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      errors.push('Invalid or missing due_date (expected YYYY-MM-DD)');
    }
    if (!['whatsapp', 'email', 'sms'].includes(channelRaw)) {
      errors.push(`Unsupported contact_channel "${channelRaw}"`);
    }
    if (!contactValue) errors.push('Missing contact_value');

    if (errors.length > 0) {
      invalidRows.push({ rowNumber, raw, errors });
      continue;
    }

    const denom = denominationRaw as SupportedDenomination;
    const settlementAsset = (settlementRaw || DENOMINATIONS[denom].defaultSettlementAsset) as SupportedTokenSymbol;

    const candidate: CreateReceivableInput = {
      businessId,
      debtorName,
      amount,
      denomination: denom,
      dueDate,
      preferredSettlementAsset: settlementAsset,
      contactChannel: channelRaw as 'whatsapp' | 'email' | 'sms',
      contactValue,
      externalReference: raw.external_reference ?? raw.invoice_number ?? undefined,
      description: raw.description ?? raw.reason ?? '',
      notes: raw.notes ?? undefined,
    };

    try {
      const { amountMinor } = validateReceivableInput(candidate);
      const dupes = await checkReceivableDuplicates({
        businessId,
        debtorName,
        amountMinor,
        denomination: denom,
        dueDate,
        externalReference: candidate.externalReference,
      });

      if (dupes.length > 0) {
        duplicateRows.push({ rowNumber, raw, matches: dupes });
      } else {
        validRows.push({ rowNumber, normalized: candidate, warnings: [] });
      }
    } catch (err) {
      invalidRows.push({
        rowNumber,
        raw,
        errors: [err instanceof Error ? err.message : String(err)],
      });
    }
  }

  return {
    totalRows: records.length,
    validCount: validRows.length,
    invalidCount: invalidRows.length,
    duplicateCount: duplicateRows.length,
    validRows,
    invalidRows,
    duplicateRows,
  };
}

export async function commitCsvReceivablesImport(
  businessId: string,
  actorUserId: string,
  rows: CreateReceivableInput[],
) {
  const created: unknown[] = [];
  const failed: Array<{ index: number; error: string }> = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    try {
      const rec = await createReceivable({
        ...row,
        businessId,
        actorUserId,
        actorType: 'owner',
      });
      created.push(rec);
    } catch (err) {
      failed.push({
        index: i,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return {
    createdCount: created.length,
    failedCount: failed.length,
    created,
    failed,
  };
}

export type OffChainPaymentMethod = 'bank_transfer' | 'cash' | 'pos' | 'other';

/**
 * Owner-verified off-chain settlement (e.g., direct bank transfer to business account or cash in store).
 * - Strictly requires explicit owner action; never invoked automatically on unverified debtor claims.
 * - Updates receivable outstanding_amount_minor & status and expires open on-chain payment links when fully paid.
 * - Intentionally does NOT credit on-chain `ledger_entries` (cNGN/USDT), keeping Celo smart-wallet reconciliation drift at 0.
 */
export async function markReceivablePaidOffChain(params: {
  businessId: string;
  receivableId: string;
  actorUserId: string;
  method: OffChainPaymentMethod;
  amountDecimal?: string;
  reference?: string;
  note?: string;
}) {
  return withTransaction(async (client) => {
    const res = await client.query<{
      id: string;
      business_id: string;
      debtor_id: string;
      denomination: SupportedDenomination;
      outstanding_amount_minor: string;
      original_amount_minor: string;
      status: string;
      business_name: string;
      debtor_name: string;
      debtor_phone: string | null;
    }>(
      `SELECT r.id, r.business_id, r.debtor_id, r.denomination,
              r.outstanding_amount_minor, r.original_amount_minor, r.status,
              b.name AS business_name, d.display_name AS debtor_name, d.phone AS debtor_phone
       FROM receivables r
       JOIN businesses b ON b.id = r.business_id
       JOIN debtors d ON d.id = r.debtor_id
       WHERE r.id = $1 AND r.business_id = $2
       FOR UPDATE OF r`,
      [params.receivableId, params.businessId],
    );

    const row = res.rows[0];
    if (!row) throw new NotFoundError('Receivable not found');

    const outstandingMinor = BigInt(row.outstanding_amount_minor);
    if (outstandingMinor <= 0n || row.status === 'paid') {
      throw new ValidationError('This receivable is already fully paid.');
    }

    const minorDecimals = DENOMINATIONS[row.denomination].minorDecimals;
    let settleMinor = outstandingMinor;
    if (params.amountDecimal && params.amountDecimal.trim()) {
      settleMinor = parseDecimalToUnits(params.amountDecimal.trim(), minorDecimals);
      if (settleMinor <= 0n) {
        throw new ValidationError('Settlement amount must be greater than zero.');
      }
      if (settleMinor > outstandingMinor) {
        settleMinor = outstandingMinor;
      }
    }

    const remainingMinor = outstandingMinor - settleMinor;
    const nextStatus = remainingMinor === 0n ? 'paid' : 'partially_paid';

    const updated = await client.query(
      `UPDATE receivables
       SET outstanding_amount_minor = $1,
           status = $2,
           updated_at = NOW()
       WHERE id = $3 AND business_id = $4
       RETURNING *`,
      [remainingMinor.toString(), nextStatus, params.receivableId, params.businessId],
    );

    if (remainingMinor === 0n) {
      await client.query(
        `UPDATE payment_requests
         SET status = 'expired'
         WHERE receivable_id = $1 AND business_id = $2
           AND status IN ('created', 'awaiting_payment')`,
        [params.receivableId, params.businessId],
      );
    }

    const settledFormatted = formatUnitsToDecimal(settleMinor, minorDecimals);
    const remainingFormatted = formatUnitsToDecimal(remainingMinor, minorDecimals);

    await recordAuditEvent(
      {
        businessId: params.businessId,
        actorType: 'owner',
        actorId: params.actorUserId,
        eventType: 'receivable.settled_offchain',
        entityType: 'receivable',
        entityId: params.receivableId,
        reason: `Owner confirmed off-chain ${params.method} payment of ${row.denomination} ${settledFormatted} from ${row.debtor_name} (on-chain Celo ledger untouched, 0 drift)`,
        metadata: {
          method: params.method,
          denomination: row.denomination,
          settledMinor: settleMinor.toString(),
          settledFormatted,
          remainingMinor: remainingMinor.toString(),
          remainingFormatted,
          reference: params.reference ?? null,
          note: params.note ?? null,
          onChainLedgerCredited: false,
        },
      },
      client,
    );

    return {
      receivable: updated.rows[0]!,
      denomination: row.denomination,
      settledFormatted,
      remainingFormatted,
      method: params.method,
      businessName: row.business_name,
      debtorId: row.debtor_id,
      debtorName: row.debtor_name,
      debtorPhone: row.debtor_phone,
    };
  });
}
