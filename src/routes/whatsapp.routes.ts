import { Hono } from 'hono';
import { query } from '../db/pool.js';
import { getEnv } from '../config/env.js';
import { getBaileysStatus, resetBaileysSession } from '../integrations/whatsapp/baileys.js';
import { whatsAppClient } from '../integrations/whatsapp/client.js';
import { processInboundWhatsAppWebhookMessage } from '../services/agent.service.js';
import { requireAuth, type AppVariables } from '../middleware/auth.middleware.js';
import { ForbiddenError, UnauthorizedError } from '../lib/errors.js';

export const whatsappRoutes = new Hono<{ Variables: AppVariables }>();

async function isWhatsAppOperator(userId: string, activeBusinessId: string | null): Promise<boolean> {
  const adminBusinessId = getEnv().WHATSAPP_ADMIN_BUSINESS_ID.trim();
  if (!adminBusinessId) return true;
  if (activeBusinessId === adminBusinessId) return true;
  const { rows } = await query<{ role: string }>(
    `SELECT role FROM business_memberships WHERE user_id = $1 AND business_id = $2 LIMIT 1`,
    [userId, adminBusinessId],
  );
  return rows.length > 0;
}

/**
 * Authenticated Baileys WhatsApp linking status & QR code (used in Dashboard Settings).
 * Only the platform operator receives the QR code and permission to relink the shared bot number.
 */
whatsappRoutes.get('/whatsapp/baileys/status', requireAuth, async (c) => {
  const env = getEnv();
  const user = c.get('user');
  const canManage = await isWhatsAppOperator(user.id, user.activeBusinessId);
  const status = getBaileysStatus();
  return c.json({
    provider: env.WHATSAPP_PROVIDER,
    canManage,
    baileys: canManage
      ? status
      : {
          status: status.status,
          connectedPhone: status.connectedPhone,
          qrDataUrl: null,
          lastError: null,
        },
  });
});

/**
 * Reset Baileys session in PostgreSQL and generate a fresh QR code (operator only).
 */
whatsappRoutes.post('/whatsapp/baileys/reset', requireAuth, async (c) => {
  const env = getEnv();
  if (env.WHATSAPP_PROVIDER !== 'baileys') {
    return c.json({ provider: env.WHATSAPP_PROVIDER, message: 'WHATSAPP_PROVIDER is not set to baileys' }, 400);
  }
  const user = c.get('user');
  const canManage = await isWhatsAppOperator(user.id, user.activeBusinessId);
  if (!canManage) {
    throw new ForbiddenError('Only the platform operator can relink the shared WhatsApp bot number');
  }
  await resetBaileysSession();
  return c.json({ ok: true, canManage: true, baileys: getBaileysStatus() });
});

/**
 * Meta WhatsApp Business Cloud API Webhook Verification Challenge
 * Configure callback URL in Meta App Dashboard:
 *   GET https://<your-domain>/api/v1/webhooks/whatsapp
 */
whatsappRoutes.get('/whatsapp', (c) => {
  const result = whatsAppClient.verifyChallenge({
    mode: c.req.query('hub.mode'),
    token: c.req.query('hub.verify_token'),
    challenge: c.req.query('hub.challenge'),
  });
  if (!result.ok || !result.challenge) {
    return c.text(result.reason ?? 'Forbidden', 403);
  }
  return c.text(result.challenge, 200);
});

/**
 * Meta WhatsApp Business Cloud API Inbound Webhook (Owner Bot + Debtor Replies + Delivery Statuses)
 * Validates X-Hub-Signature-256 HMAC signature against WHATSAPP_APP_SECRET before processing.
 */
whatsappRoutes.post('/whatsapp', async (c) => {
  const rawBody = await c.req.text();
  const signature = c.req.header('X-Hub-Signature-256');

  const valid = whatsAppClient.verifySignature(rawBody, signature);
  if (!valid) {
    throw new UnauthorizedError('Invalid Meta X-Hub-Signature-256 webhook signature');
  }

  const payload = JSON.parse(rawBody) as unknown;
  const { messages, statuses } = whatsAppClient.parseWebhookPayload(payload);

  // Update outbound delivery statuses (sent / delivered / read / failed)
  for (const st of statuses) {
    await query(
      `UPDATE messages
       SET delivery_status = $1
       WHERE provider_message_id = $2`,
      [st.status, st.providerMessageId],
    );
  }

  const results = [];
  for (const msg of messages) {
    const outcome = await processInboundWhatsAppWebhookMessage(msg);
    results.push({ providerMessageId: msg.providerMessageId, ...outcome });
  }

  return c.json({ received: true, processedMessages: results.length, statusesUpdated: statuses.length, results });
});
