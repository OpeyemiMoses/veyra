import { Hono } from 'hono';
import { z } from 'zod';
import {
  clearOwnerChatHistory,
  getOwnerChatHistory,
  runOwnerAgentChat,
} from '../services/agent.service.js';
import { getBusinessById } from '../services/business.service.js';
import { listBusinessPermissions } from '../services/wallet.service.js';
import {
  requireAuth,
  requireBusinessAccess,
  type AppVariables,
} from '../middleware/auth.middleware.js';
import { ValidationError } from '../lib/errors.js';

export const agentRoutes = new Hono<{ Variables: AppVariables }>();

agentRoutes.use('*', requireAuth);

agentRoutes.post(
  '/:businessId/agent/chat',
  requireBusinessAccess(['owner', 'operator']),
  async (c) => {
    const body = z.object({ message: z.string().min(1).max(4000) }).safeParse(await c.req.json());
    if (!body.success) throw new ValidationError('Message text is required');

    const result = await runOwnerAgentChat({
      businessId: c.get('businessId'),
      userId: c.get('user').id,
      channel: 'api_chat',
      message: body.data.message,
    });
    return c.json(result);
  },
);

agentRoutes.get(
  '/:businessId/agent/history',
  requireBusinessAccess(['owner', 'operator']),
  async (c) => {
    const limit = Number(c.req.query('limit') ?? '50');
    const messages = await getOwnerChatHistory(
      c.get('businessId'),
      c.get('user').id,
      Number.isFinite(limit) ? limit : 50,
    );
    return c.json({ messages });
  },
);

agentRoutes.delete(
  '/:businessId/agent/history',
  requireBusinessAccess(['owner', 'operator']),
  async (c) => {
    await clearOwnerChatHistory(c.get('businessId'), c.get('user').id);
    return c.json({ cleared: true });
  },
);

agentRoutes.get('/:businessId/agent/status', requireBusinessAccess(), async (c) => {
  const businessId = c.get('businessId');
  const [business, permissions] = await Promise.all([
    getBusinessById(businessId),
    listBusinessPermissions(businessId),
  ]);
  return c.json({
    agentStatus: {
      businessId,
      businessStatus: business.status,
      agentPaused: business.agent_paused,
      treasuryPaused: business.treasury_paused,
      walletProvisioned: Boolean(business.wallet_address),
      walletAddress: business.wallet_address ?? null,
      activePermissionsCount: permissions.filter((p) => p.status === 'active').length,
      permissions,
    },
  });
});
