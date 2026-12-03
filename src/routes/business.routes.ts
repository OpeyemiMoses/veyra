import { Hono } from 'hono';
import { z } from 'zod';
import {
  createBusiness,
  getBusinessById,
  listUserBusinesses,
  setBusinessAgentPaused,
  switchActiveBusiness,
  updateBusiness,
} from '../services/business.service.js';
import { listAuditEvents } from '../services/audit.service.js';
import {
  listBusinessPolicies,
  updateBusinessPolicy,
  type PolicyType,
} from '../services/policy.service.js';
import {
  requireAuth,
  requireBusinessAccess,
  type AppVariables,
} from '../middleware/auth.middleware.js';
import { ValidationError } from '../lib/errors.js';

export const businessRoutes = new Hono<{ Variables: AppVariables }>();

businessRoutes.use('*', requireAuth);

const createBusinessSchema = z.object({
  name: z.string().min(2).max(160),
  legalName: z.string().max(160).optional(),
  businessType: z.string().max(80).optional(),
  description: z.string().max(500).optional(),
  operatingDenomination: z.enum(['NGN', 'USD']),
  timezone: z.string().max(64).optional(),
});

businessRoutes.post('/', async (c) => {
  const parsed = createBusinessSchema.safeParse(await c.req.json());
  if (!parsed.success) throw new ValidationError('Invalid business payload', parsed.error.issues);
  const business = await createBusiness({
    ...parsed.data,
    ownerUserId: c.get('user').id,
  });
  return c.json({ business }, 201);
});

businessRoutes.get('/', async (c) => {
  const businesses = await listUserBusinesses(c.get('user').id);
  return c.json({ businesses });
});

businessRoutes.get('/:businessId', requireBusinessAccess(), async (c) => {
  const business = await getBusinessById(c.get('businessId'));
  return c.json({ business });
});

businessRoutes.patch('/:businessId', requireBusinessAccess(['owner']), async (c) => {
  const parsed = createBusinessSchema.partial().safeParse(await c.req.json());
  if (!parsed.success) throw new ValidationError('Invalid update payload', parsed.error.issues);
  const business = await updateBusiness(c.get('businessId'), c.get('user').id, parsed.data);
  return c.json({ business });
});

businessRoutes.post('/:businessId/switch', requireBusinessAccess(), async (c) => {
  const business = await switchActiveBusiness(c.get('user').id, c.get('businessId'));
  return c.json({ activeBusiness: business });
});

businessRoutes.get('/:businessId/activity', requireBusinessAccess(), async (c) => {
  const limit = Number(c.req.query('limit') ?? 50);
  const events = await listAuditEvents(c.get('businessId'), { limit });
  return c.json({ events });
});

businessRoutes.get('/:businessId/policies', requireBusinessAccess(), async (c) => {
  const policies = await listBusinessPolicies(c.get('businessId'));
  return c.json({ policies });
});

businessRoutes.patch('/:businessId/policies/:policyType', requireBusinessAccess(['owner']), async (c) => {
  const policyType = c.req.param('policyType') as PolicyType;
  if (!['collection', 'arrangement', 'treasury_conversion', 'communication'].includes(policyType)) {
    throw new ValidationError('Invalid policyType');
  }
  const body = z.record(z.unknown()).safeParse(await c.req.json());
  if (!body.success) throw new ValidationError('Policy configuration object required');
  const policy = await updateBusinessPolicy({
    businessId: c.get('businessId'),
    policyType,
    configuration: body.data,
    actorUserId: c.get('user').id,
  });
  return c.json({ policy });
});

businessRoutes.post('/:businessId/agent/pause', requireBusinessAccess(['owner']), async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { reason?: string };
  const business = await setBusinessAgentPaused(
    c.get('businessId'),
    c.get('user').id,
    true,
    body.reason ?? 'Owner paused agent operations',
  );
  return c.json({ business });
});

businessRoutes.post('/:businessId/agent/resume', requireBusinessAccess(['owner']), async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { reason?: string };
  const business = await setBusinessAgentPaused(
    c.get('businessId'),
    c.get('user').id,
    false,
    body.reason ?? 'Owner resumed agent operations',
  );
  return c.json({ business });
});
