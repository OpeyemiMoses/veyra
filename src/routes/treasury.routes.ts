import { Hono } from 'hono';
import { z } from 'zod';
import {
  executeTreasuryConversion,
  getBusinessTreasuryOverview,
  listBusinessConversions,
  quoteTreasuryConversion,
} from '../services/treasury.service.js';
import { textileFxClient } from '../integrations/textile/client.js';
import {
  requireAuth,
  requireBusinessAccess,
  type AppVariables,
} from '../middleware/auth.middleware.js';
import { ValidationError } from '../lib/errors.js';

export const treasuryRoutes = new Hono<{ Variables: AppVariables }>();

treasuryRoutes.use('*', requireAuth);

treasuryRoutes.get('/:businessId/treasury', requireBusinessAccess(), async (c) => {
  const overview = await getBusinessTreasuryOverview(c.get('businessId'));
  return c.json({ treasury: overview });
});

treasuryRoutes.get('/:businessId/treasury/fx-levels', requireBusinessAccess(), async (c) => {
  const levels = await textileFxClient.getLevels();
  return c.json(levels);
});

treasuryRoutes.get('/:businessId/treasury/conversions', requireBusinessAccess(), async (c) => {
  const conversions = await listBusinessConversions(c.get('businessId'));
  return c.json({ conversions });
});

treasuryRoutes.post(
  '/:businessId/treasury/conversions/quote',
  requireBusinessAccess(['owner', 'operator']),
  async (c) => {
    const body = z
      .object({
        sourceAsset: z.enum(['cNGN', 'USDT']),
        destinationAsset: z.enum(['cNGN', 'USDT']),
        sourceAmountDecimal: z.string().min(1),
        firm: z.boolean().optional().default(false),
        takerProof: z.record(z.unknown()).optional(),
        sourcePaymentId: z.string().uuid().optional(),
      })
      .safeParse(await c.req.json());
    if (!body.success) throw new ValidationError('Invalid conversion quote payload', body.error.issues);

    const quote = await quoteTreasuryConversion({
      businessId: c.get('businessId'),
      actorId: c.get('user').id,
      actorType: c.get('businessRole') === 'owner' ? 'owner' : 'operator',
      ...body.data,
    });
    return c.json(quote);
  },
);

treasuryRoutes.post(
  '/:businessId/treasury/conversions/execute',
  requireBusinessAccess(['owner']),
  async (c) => {
    const body = z.object({ conversionId: z.string().uuid() }).safeParse(await c.req.json());
    if (!body.success) throw new ValidationError('conversionId UUID required');

    const result = await executeTreasuryConversion({
      businessId: c.get('businessId'),
      conversionId: body.data.conversionId,
      actorId: c.get('user').id,
      actorType: 'owner',
    });
    return c.json(result);
  },
);
