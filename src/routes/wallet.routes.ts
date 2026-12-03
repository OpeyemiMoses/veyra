import { Hono } from 'hono';
import type { Address, Hex } from 'viem';
import { z } from 'zod';
import {
  confirmAgentSessionGranted,
  getWalletLiveOnChainStatus,
  listBusinessPermissions,
  prepareAgentSessionPermission,
  provisionBusinessWallet,
  revokeAgentPermission,
} from '../services/wallet.service.js';
import { lookupErc8004Identity } from '../integrations/altana/client.js';
import {
  requireAuth,
  requireBusinessAccess,
  type AppVariables,
} from '../middleware/auth.middleware.js';
import { ValidationError } from '../lib/errors.js';

export const walletRoutes = new Hono<{ Variables: AppVariables }>();

walletRoutes.use('*', requireAuth);

const ethAddress = z.string().regex(/^0x[a-fA-F0-9]{40}$/) as z.ZodType<Address>;
const txHashSchema = z.string().regex(/^0x[a-fA-F0-9]{64}$/) as z.ZodType<Hex>;

walletRoutes.post('/:businessId/wallet/provision', requireBusinessAccess(['owner']), async (c) => {
  const body = z
    .object({
      walletAddress: ethAddress.optional(),
      passkeyCredentialId: z.string().optional(),
      ownerAdminAddress: ethAddress.optional(),
    })
    .safeParse(await c.req.json().catch(() => ({})));
  if (!body.success) throw new ValidationError('Invalid wallet provisioning payload', body.error.issues);

  const result = await provisionBusinessWallet({
    businessId: c.get('businessId'),
    ownerUserId: c.get('user').id,
    ...body.data,
  });
  return c.json(result, 201);
});

walletRoutes.get('/:businessId/wallet', requireBusinessAccess(), async (c) => {
  const status = await getWalletLiveOnChainStatus(c.get('businessId'));
  return c.json({ wallet: status });
});

walletRoutes.get('/:businessId/wallet/permissions', requireBusinessAccess(), async (c) => {
  const permissions = await listBusinessPermissions(c.get('businessId'));
  return c.json({ permissions });
});

walletRoutes.post(
  '/:businessId/wallet/permissions/prepare',
  requireBusinessAccess(['owner']),
  async (c) => {
    const body = z
      .object({
        permissionType: z.enum(['collection', 'treasury_conversion', 'external_transfer']),
        allowedContracts: z.array(ethAddress),
        spendLimits: z.array(
          z.object({
            token: ethAddress.optional(),
            limitRaw: z.string().regex(/^\d+$/),
            period: z.enum(['minute', 'hour', 'day', 'week', 'month', 'year']),
          }),
        ),
        expiryUnixSeconds: z.number().int().positive(),
      })
      .safeParse(await c.req.json());

    if (!body.success) throw new ValidationError('Invalid permission prepare payload', body.error.issues);

    const prepared = await prepareAgentSessionPermission({
      businessId: c.get('businessId'),
      ownerUserId: c.get('user').id,
      ...body.data,
    });
    return c.json(prepared, 201);
  },
);

walletRoutes.post(
  '/:businessId/wallet/permissions/:permissionId/confirm',
  requireBusinessAccess(['owner']),
  async (c) => {
    const body = z.object({ grantTxHash: txHashSchema }).safeParse(await c.req.json());
    if (!body.success) throw new ValidationError('Valid grantTxHash required');

    const permission = await confirmAgentSessionGranted({
      businessId: c.get('businessId'),
      permissionId: c.req.param('permissionId')!,
      ownerUserId: c.get('user').id,
      grantTxHash: body.data.grantTxHash,
    });
    return c.json({ permission });
  },
);

walletRoutes.post(
  '/:businessId/wallet/permissions/:permissionId/revoke',
  requireBusinessAccess(['owner']),
  async (c) => {
    const body = z
      .object({
        revokeTxHash: txHashSchema.optional(),
        reason: z.string().max(300).optional(),
      })
      .safeParse(await c.req.json().catch(() => ({})));
    if (!body.success) throw new ValidationError('Invalid revoke payload', body.error.issues);

    const permission = await revokeAgentPermission({
      businessId: c.get('businessId'),
      permissionId: c.req.param('permissionId')!,
      ownerUserId: c.get('user').id,
      ...body.data,
    });
    return c.json({ permission });
  },
);

walletRoutes.get('/erc8004/:agentId', async (c) => {
  const idStr = c.req.param('agentId')!;
  if (!/^\d+$/.test(idStr)) throw new ValidationError('agentId must be a numeric ERC-8004 token ID');
  const identity = await lookupErc8004Identity(BigInt(idStr));
  return c.json({ identity });
});
