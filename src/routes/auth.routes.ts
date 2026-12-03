import { Hono } from 'hono';
import { z } from 'zod';
import {
  linkOwnerWhatsAppPhone,
  loginUser,
  registerUser,
  revokeAuthToken,
} from '../services/auth.service.js';
import { requireAuth, type AppVariables } from '../middleware/auth.middleware.js';
import { ValidationError } from '../lib/errors.js';

export const authRoutes = new Hono<{ Variables: AppVariables }>();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  displayName: z.string().min(2).max(120),
  whatsappPhone: z.string().min(8).max(25).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRoutes.post('/register', async (c) => {
  const parsed = registerSchema.safeParse(await c.req.json());
  if (!parsed.success) throw new ValidationError('Invalid registration payload', parsed.error.issues);
  const result = await registerUser(parsed.data);
  return c.json(result, 201);
});

authRoutes.post('/login', async (c) => {
  const parsed = loginSchema.safeParse(await c.req.json());
  if (!parsed.success) throw new ValidationError('Invalid login payload', parsed.error.issues);
  const result = await loginUser(parsed.data);
  return c.json(result);
});

authRoutes.get('/me', requireAuth, async (c) => {
  return c.json({ user: c.get('user') });
});

authRoutes.post('/logout', requireAuth, async (c) => {
  const token = c.req.header('Authorization')!.slice('Bearer '.length).trim();
  await revokeAuthToken(token);
  return c.json({ ok: true });
});

authRoutes.post('/whatsapp-phone', requireAuth, async (c) => {
  const body = z.object({ whatsappPhone: z.string().min(8).max(25) }).safeParse(await c.req.json());
  if (!body.success) throw new ValidationError('Valid international WhatsApp phone required');
  const normalized = await linkOwnerWhatsAppPhone(c.get('user').id, body.data.whatsappPhone);
  return c.json({ whatsappPhone: normalized });
});
