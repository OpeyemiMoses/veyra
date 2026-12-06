import { Hono } from 'hono';
import { z } from 'zod';
import {
  calculateCollectionPriorities,
  checkReceivableDuplicates,
  commitCsvReceivablesImport,
  createReceivable,
  getReceivableDetail,
  listReceivables,
  markReceivablePaidOffChain,
  previewCsvReceivablesImport,
  validateReceivableInput,
} from '../services/receivable.service.js';
import { whatsAppClient } from '../integrations/whatsapp/client.js';
import { query } from '../db/pool.js';
import {
  decideApproval,
  listApprovals,
  listBusinessMessages,
  runAutonomousCollectionSweep,
  sendCollectionWhatsAppMessage,
} from '../services/messaging.service.js';
import {
  requireAuth,
  requireBusinessAccess,
  type AppVariables,
} from '../middleware/auth.middleware.js';
import { ValidationError } from '../lib/errors.js';

export const receivableRoutes = new Hono<{ Variables: AppVariables }>();

receivableRoutes.use('*', requireAuth);

const createReceivableSchema = z.object({
  debtorName: z.string().min(2),
  amount: z.string().min(1),
  denomination: z.enum(['NGN', 'USD']),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  preferredSettlementAsset: z.enum(['cNGN', 'USDT']).optional(),
  contactChannel: z.enum(['whatsapp', 'email', 'sms']),
  contactValue: z.string().min(3),
  externalReference: z.string().optional(),
  description: z.string().optional(),
  notes: z.string().optional(),
});

receivableRoutes.post(
  '/:businessId/receivables/drafts',
  requireBusinessAccess(['owner', 'operator']),
  async (c) => {
    const parsed = createReceivableSchema.safeParse(await c.req.json());
    if (!parsed.success) throw new ValidationError('Invalid receivable draft', parsed.error.issues);
    const businessId = c.get('businessId');
    const validated = validateReceivableInput({ ...parsed.data, businessId });
    const duplicates = await checkReceivableDuplicates({
      businessId,
      debtorName: parsed.data.debtorName,
      amountMinor: validated.amountMinor,
      denomination: parsed.data.denomination,
      dueDate: parsed.data.dueDate,
      externalReference: parsed.data.externalReference,
    });
    return c.json({
      valid: true,
      normalized: {
        ...parsed.data,
        amountMinor: validated.amountMinor.toString(),
        preferredSettlementAsset: validated.settlementAsset,
        contactValue: validated.normalizedContact,
      },
      possibleDuplicates: duplicates,
    });
  },
);

receivableRoutes.post(
  '/:businessId/receivables',
  requireBusinessAccess(['owner', 'operator']),
  async (c) => {
    const parsed = createReceivableSchema.safeParse(await c.req.json());
    if (!parsed.success) throw new ValidationError('Invalid receivable payload', parsed.error.issues);
    const receivable = await createReceivable({
      ...parsed.data,
      businessId: c.get('businessId'),
      actorUserId: c.get('user').id,
      actorType: c.get('businessRole') === 'owner' ? 'owner' : 'operator',
    });
    return c.json({ receivable }, 201);
  },
);

receivableRoutes.get('/:businessId/receivables', requireBusinessAccess(), async (c) => {
  const status = c.req.query('status');
  const overdueOnly = c.req.query('overdueOnly') === 'true';
  const receivables = await listReceivables(c.get('businessId'), { status, overdueOnly });
  return c.json({ receivables });
});

receivableRoutes.get(
  '/:businessId/receivables/:receivableId',
  requireBusinessAccess(),
  async (c) => {
    const detail = await getReceivableDetail(
      c.get('businessId'),
      c.req.param('receivableId')!,
    );
    return c.json(detail);
  },
);

receivableRoutes.post(
  '/:businessId/receivables/:receivableId/mark-paid-offchain',
  requireBusinessAccess(['owner']),
  async (c) => {
    const body = z
      .object({
        method: z.enum(['bank_transfer', 'cash', 'pos', 'other']).default('bank_transfer'),
        amountDecimal: z.string().optional(),
        reference: z.string().max(120).optional(),
        note: z.string().max(300).optional(),
        notifyDebtor: z.boolean().optional().default(true),
      })
      .safeParse(await c.req.json().catch(() => ({})));
    if (!body.success) throw new ValidationError('Invalid off-chain settlement payload', body.error.issues);

    const result = await markReceivablePaidOffChain({
      businessId: c.get('businessId'),
      receivableId: c.req.param('receivableId')!,
      actorUserId: c.get('user').id,
      method: body.data.method,
      amountDecimal: body.data.amountDecimal,
      reference: body.data.reference,
      note: body.data.note,
    });

    if (body.data.notifyDebtor && result.debtorPhone) {
      const methodLabel = body.data.method.replace('_', ' ');
      const msg =
        result.receivable.status === 'paid'
          ? `Hello ${result.debtorName}, ${result.businessName} has confirmed your ${methodLabel} payment of ${result.denomination} ${result.settledFormatted}. Your invoice is now marked paid and reminders have stopped. Thank you!`
          : `Hello ${result.debtorName}, ${result.businessName} has confirmed your ${methodLabel} payment of ${result.denomination} ${result.settledFormatted}. Your remaining balance is ${result.denomination} ${result.remainingFormatted}. Thank you!`;
      let providerMessageId: string | null = null;
      let deliveryStatus = 'sent';
      try {
        const sent = await whatsAppClient.sendTextMessage({
          toPhone: result.debtorPhone,
          text: msg,
        });
        providerMessageId = sent.providerMessageId;
      } catch {
        deliveryStatus = 'failed';
      }
      await query(
        `INSERT INTO messages (
          business_id, receivable_id, debtor_id, channel, direction,
          provider_message_id, content, delivery_status, sent_at
        )
        VALUES ($1, $2, $3, 'whatsapp', 'outbound', $4, $5, $6, NOW())`,
        [c.get('businessId'), result.receivable.id, result.debtorId, providerMessageId, msg, deliveryStatus],
      );
    }

    return c.json({
      status: 'settled_offchain',
      receivable: result.receivable,
      settledFormatted: result.settledFormatted,
      remainingFormatted: result.remainingFormatted,
      method: result.method,
      onChainLedgerCredited: false,
    });
  },
);

receivableRoutes.post(
  '/:businessId/receivables/import/preview',
  requireBusinessAccess(['owner', 'operator']),
  async (c) => {
    const body = z.object({ csv: z.string().min(1) }).safeParse(await c.req.json());
    if (!body.success) throw new ValidationError('CSV string payload required');
    const preview = await previewCsvReceivablesImport(c.get('businessId'), body.data.csv);
    return c.json(preview);
  },
);

receivableRoutes.post(
  '/:businessId/receivables/import/commit',
  requireBusinessAccess(['owner', 'operator']),
  async (c) => {
    const body = z.object({ rows: z.array(createReceivableSchema).min(1) }).safeParse(await c.req.json());
    if (!body.success) throw new ValidationError('Valid rows array required', body.error.issues);
    const businessId = c.get('businessId');
    const result = await commitCsvReceivablesImport(
      businessId,
      c.get('user').id,
      body.data.rows.map((r) => ({ ...r, businessId })),
    );
    return c.json(result, 201);
  },
);

receivableRoutes.post(
  '/:businessId/receivables/:receivableId/collection-actions',
  requireBusinessAccess(['owner', 'operator']),
  async (c) => {
    const body = z
      .object({
        templateName: z.string().optional(),
        customNote: z.string().max(400).optional(),
        includePaymentLink: z.boolean().optional(),
      })
      .safeParse(await c.req.json().catch(() => ({})));
    if (!body.success) throw new ValidationError('Invalid collection action payload', body.error.issues);

    const result = await sendCollectionWhatsAppMessage({
      businessId: c.get('businessId'),
      receivableId: c.req.param('receivableId')!,
      actorId: c.get('user').id,
      actorType: c.get('businessRole') === 'owner' ? 'owner' : 'operator',
      ...body.data,
    });
    return c.json(result, 201);
  },
);

receivableRoutes.get('/:businessId/collections', requireBusinessAccess(), async (c) => {
  const [priorities, messages, approvals] = await Promise.all([
    calculateCollectionPriorities(c.get('businessId')),
    listBusinessMessages(c.get('businessId'), 40),
    listApprovals(c.get('businessId')),
  ]);
  return c.json({ queue: priorities, messages, approvals });
});

receivableRoutes.post(
  '/:businessId/collections/sweep',
  requireBusinessAccess(['owner', 'operator']),
  async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { maxMessages?: number };
    const result = await runAutonomousCollectionSweep({
      businessId: c.get('businessId'),
      actorId: c.get('user').id,
      actorType: c.get('businessRole') === 'owner' ? 'owner' : 'operator',
      maxMessages: typeof body.maxMessages === 'number' ? body.maxMessages : 10,
    });
    return c.json(result);
  },
);

receivableRoutes.get('/:businessId/messages', requireBusinessAccess(), async (c) => {
  const limit = Number(c.req.query('limit') ?? '40');
  const messages = await listBusinessMessages(c.get('businessId'), Number.isFinite(limit) ? limit : 40);
  return c.json({ messages });
});

receivableRoutes.get('/:businessId/approvals', requireBusinessAccess(), async (c) => {
  const status = c.req.query('status');
  const approvals = await listApprovals(c.get('businessId'), status);
  return c.json({ approvals });
});

receivableRoutes.post(
  '/:businessId/approvals/:approvalId/decide',
  requireBusinessAccess(['owner']),
  async (c) => {
    const body = z.object({ decision: z.enum(['approved', 'rejected']) }).safeParse(await c.req.json());
    if (!body.success) throw new ValidationError('decision must be "approved" or "rejected"');
    const approval = await decideApproval({
      businessId: c.get('businessId'),
      approvalId: c.req.param('approvalId')!,
      userId: c.get('user').id,
      decision: body.data.decision,
    });
    return c.json({ approval });
  },
);
