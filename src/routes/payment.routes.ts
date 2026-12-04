import { Hono } from 'hono';
import type { Hex } from 'viem';
import { z } from 'zod';
import {
  createPaymentRequest,
  getPublicPaymentRequest,
  listBusinessPayments,
  submitAndVerifyPaymentTransaction,
} from '../services/payment.service.js';
import {
  requireAuth,
  requireBusinessAccess,
  type AppVariables,
} from '../middleware/auth.middleware.js';
import { ValidationError } from '../lib/errors.js';

export const paymentRoutes = new Hono<{ Variables: AppVariables }>();

// Public checkout endpoints (strictly scoped to one payment reference, minimal data only)
paymentRoutes.get('/payment-requests/:publicReference', async (c) => {
  const checkout = await getPublicPaymentRequest(c.req.param('publicReference')!);
  return c.json({ checkout });
});

paymentRoutes.post('/payment-requests/:publicReference/submit', async (c) => {
  const body = z
    .object({
      txHash: z.string().regex(/^0x[a-fA-F0-9]{64}$/) as z.ZodType<Hex>,
      paidAsset: z.enum(['cNGN', 'USDT']).optional(),
    })
    .safeParse(await c.req.json());
  if (!body.success) throw new ValidationError('Valid Celo transaction hash (0x...) required');

  const result = await submitAndVerifyPaymentTransaction({
    publicReference: c.req.param('publicReference')!,
    txHash: body.data.txHash,
    paidAsset: body.data.paidAsset,
  });
  return c.json(result);
});

// Authenticated business payment endpoints
paymentRoutes.post(
  '/businesses/:businessId/payment-requests',
  requireAuth,
  requireBusinessAccess(['owner', 'operator']),
  async (c) => {
    const body = z
      .object({
        receivableId: z.string().uuid(),
        amountOverride: z.string().optional(),
        expiresInHours: z.number().int().min(1).max(336).optional(),
        idempotencyKey: z.string().min(4).max(128).optional(),
      })
      .safeParse(await c.req.json());
    if (!body.success) throw new ValidationError('Invalid payment request payload', body.error.issues);

    const paymentRequest = await createPaymentRequest({
      businessId: c.get('businessId'),
      receivableId: body.data.receivableId,
      actorId: c.get('user').id,
      actorType: c.get('businessRole') === 'owner' ? 'owner' : 'operator',
      amountOverride: body.data.amountOverride,
      expiresInHours: body.data.expiresInHours,
      idempotencyKey: body.data.idempotencyKey,
    });
    return c.json({ paymentRequest }, 201);
  },
);

paymentRoutes.get(
  '/businesses/:businessId/payments',
  requireAuth,
  requireBusinessAccess(),
  async (c) => {
    const payments = await listBusinessPayments(c.get('businessId'));
    return c.json({ payments });
  },
);
