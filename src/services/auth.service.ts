import { query } from '../db/pool.js';
import {
  generateOpaqueToken,
  hashPassword,
  normalizePhoneNumber,
  sha256Hex,
  verifyPassword,
} from '../lib/crypto.js';
import { ConflictError, ForbiddenError, UnauthorizedError } from '../lib/errors.js';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  whatsappPhone: string | null;
  activeBusinessId: string | null;
}

const SESSION_TTL_DAYS = 14;

export async function registerUser(input: {
  email: string;
  password: string;
  displayName: string;
  whatsappPhone?: string;
}): Promise<{ user: AuthUser; token: string; expiresAt: string }> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedPhone = input.whatsappPhone ? normalizePhoneNumber(input.whatsappPhone) : null;

  const existing = await query('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
  if (existing.rowCount && existing.rowCount > 0) {
    throw new ConflictError('An account with this email already exists');
  }

  const passwordHash = await hashPassword(input.password);
  const res = await query<{
    id: string;
    email: string;
    display_name: string;
    whatsapp_phone: string | null;
    active_business_id: string | null;
  }>(
    `INSERT INTO users (email, password_hash, display_name, whatsapp_phone)
     VALUES ($1, $2, $3, $4)
     RETURNING id, email, display_name, whatsapp_phone, active_business_id`,
    [normalizedEmail, passwordHash, input.displayName.trim(), normalizedPhone],
  );

  const row = res.rows[0]!;
  const session = await createAuthSession(row.id);

  return {
    user: {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      whatsappPhone: row.whatsapp_phone,
      activeBusinessId: row.active_business_id,
    },
    token: session.token,
    expiresAt: session.expiresAt,
  };
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<{ user: AuthUser; token: string; expiresAt: string }> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const res = await query<{
    id: string;
    email: string;
    password_hash: string;
    display_name: string;
    whatsapp_phone: string | null;
    active_business_id: string | null;
  }>(
    `SELECT id, email, password_hash, display_name, whatsapp_phone, active_business_id
     FROM users WHERE email = $1`,
    [normalizedEmail],
  );

  const row = res.rows[0];
  if (!row || !(await verifyPassword(input.password, row.password_hash))) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const session = await createAuthSession(row.id);
  return {
    user: {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      whatsappPhone: row.whatsapp_phone,
      activeBusinessId: row.active_business_id,
    },
    token: session.token,
    expiresAt: session.expiresAt,
  };
}

async function createAuthSession(userId: string): Promise<{ token: string; expiresAt: string }> {
  const token = generateOpaqueToken(32);
  const tokenHash = sha256Hex(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();

  await query(
    `INSERT INTO auth_sessions (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3)`,
    [userId, tokenHash, expiresAt],
  );

  return { token, expiresAt };
}

export async function authenticateToken(token: string): Promise<AuthUser> {
  const tokenHash = sha256Hex(token);
  const res = await query<{
    id: string;
    email: string;
    display_name: string;
    whatsapp_phone: string | null;
    active_business_id: string | null;
  }>(
    `SELECT u.id, u.email, u.display_name, u.whatsapp_phone, u.active_business_id
     FROM auth_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()`,
    [tokenHash],
  );

  const row = res.rows[0];
  if (!row) {
    throw new UnauthorizedError('Invalid or expired session token');
  }

  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    whatsappPhone: row.whatsapp_phone,
    activeBusinessId: row.active_business_id,
  };
}

export async function revokeAuthToken(token: string): Promise<void> {
  const tokenHash = sha256Hex(token);
  await query('UPDATE auth_sessions SET revoked_at = NOW() WHERE token_hash = $1', [tokenHash]);
}

export async function linkOwnerWhatsAppPhone(userId: string, phone: string): Promise<string> {
  const normalized = normalizePhoneNumber(phone);
  await query('UPDATE users SET whatsapp_phone = $1, updated_at = NOW() WHERE id = $2', [
    normalized,
    userId,
  ]);
  return normalized;
}

export async function findOwnerByWhatsAppPhone(phone: string): Promise<AuthUser | null> {
  const normalized = normalizePhoneNumber(phone);
  const res = await query<{
    id: string;
    email: string;
    display_name: string;
    whatsapp_phone: string | null;
    active_business_id: string | null;
  }>(
    `SELECT id, email, display_name, whatsapp_phone, active_business_id
     FROM users
     WHERE whatsapp_phone = $1`,
    [normalized],
  );
  const row = res.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    whatsappPhone: row.whatsapp_phone,
    activeBusinessId: row.active_business_id,
  };
}

export async function assertBusinessMembership(
  userId: string,
  businessId: string,
  allowedRoles?: Array<'owner' | 'operator' | 'viewer'>,
): Promise<{ role: 'owner' | 'operator' | 'viewer' }> {
  const res = await query<{ role: 'owner' | 'operator' | 'viewer'; status: string }>(
    `SELECT role, status
     FROM business_members
     WHERE business_id = $1 AND user_id = $2`,
    [businessId, userId],
  );
  const row = res.rows[0];
  if (!row || row.status !== 'active') {
    throw new ForbiddenError('You do not have access to this business');
  }
  if (allowedRoles && !allowedRoles.includes(row.role)) {
    throw new ForbiddenError(`Role "${row.role}" is not permitted for this action`);
  }
  return { role: row.role };
}
