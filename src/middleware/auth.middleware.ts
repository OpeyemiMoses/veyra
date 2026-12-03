import type { Context, Next } from 'hono';
import {
  assertBusinessMembership,
  authenticateToken,
  type AuthUser,
} from '../services/auth.service.js';
import { UnauthorizedError, ValidationError } from '../lib/errors.js';

export type AppVariables = {
  user: AuthUser;
  businessId: string;
  businessRole?: 'owner' | 'operator' | 'viewer';
};

export async function requireAuth(c: Context<{ Variables: AppVariables }>, next: Next) {
  const header = c.req.header('Authorization');
  if (!header || !header.startsWith('Bearer ')) {
    throw new UnauthorizedError('Missing Bearer authorization token');
  }
  const token = header.slice('Bearer '.length).trim();
  const user = await authenticateToken(token);
  c.set('user', user);
  await next();
}

export function requireBusinessAccess(allowedRoles?: Array<'owner' | 'operator' | 'viewer'>) {
  return async (c: Context<{ Variables: AppVariables }>, next: Next) => {
    const user = c.get('user');
    const businessId = c.req.param('businessId');
    if (!businessId) {
      throw new ValidationError('Missing businessId route parameter');
    }
    const { role } = await assertBusinessMembership(user.id, businessId, allowedRoles);
    c.set('businessId', businessId);
    c.set('businessRole', role);
    await next();
  };
}
