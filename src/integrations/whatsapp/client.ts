import { getEnv, isWhatsAppOutboundConfigured } from '../../config/env.js';
import { normalizePhoneNumber, verifyMetaWebhookSignature } from '../../lib/crypto.js';
import { AppError, IntegrationNotConfiguredError } from '../../lib/errors.js';
import { sendBaileysTextMessage } from './baileys.js';

export interface WhatsAppInboundMessage {
  providerMessageId: string;
  fromPhone: string; // normalized digits
  contactName?: string;
  text: string;
  timestamp: string;
  phoneNumberId?: string;
}

export interface WhatsAppStatusUpdate {
  providerMessageId: string;
  recipientPhone: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  timestamp: string;
  errors?: unknown[];
}

export interface WhatsAppSendResult {
  providerMessageId: string;
  waId?: string;
}

export class WhatsAppCloudClient {
  /**
   * Handle Meta GET webhook verification challenge.
   */
  verifyChallenge(params: {
    mode?: string;
    token?: string;
    challenge?: string;
  }): { ok: boolean; challenge?: string; reason?: string } {
    const env = getEnv();
    if (!env.WHATSAPP_VERIFY_TOKEN) {
      return { ok: false, reason: 'WHATSAPP_VERIFY_TOKEN is not configured' };
    }
    if (params.mode === 'subscribe' && params.token === env.WHATSAPP_VERIFY_TOKEN && params.challenge) {
      return { ok: true, challenge: params.challenge };
    }
    return { ok: false, reason: 'Invalid webhook verification token or mode' };
  }

  /**
   * Validate Meta X-Hub-Signature-256 HMAC signature against WHATSAPP_APP_SECRET.
   */
  verifySignature(rawBody: string | Buffer, signatureHeader: string | undefined): boolean {
    const env = getEnv();
    if (!env.WHATSAPP_APP_SECRET) {
      throw new IntegrationNotConfiguredError('WhatsApp Webhook Signature Verification', [
        'WHATSAPP_APP_SECRET',
      ]);
    }
    return verifyMetaWebhookSignature(rawBody, signatureHeader, env.WHATSAPP_APP_SECRET);
  }

  /**
   * Parse real Meta WhatsApp Cloud API webhook payload into structured inbound messages and status updates.
   */
  parseWebhookPayload(payload: unknown): {
    messages: WhatsAppInboundMessage[];
    statuses: WhatsAppStatusUpdate[];
  } {
    const messages: WhatsAppInboundMessage[] = [];
    const statuses: WhatsAppStatusUpdate[] = [];

    if (!payload || typeof payload !== 'object') return { messages, statuses };
    const entries = (payload as { entry?: unknown[] }).entry;
    if (!Array.isArray(entries)) return { messages, statuses };

    for (const entry of entries) {
      const changes = (entry as { changes?: unknown[] }).changes;
      if (!Array.isArray(changes)) continue;

      for (const change of changes) {
        const value = (change as { value?: Record<string, unknown> }).value;
        if (!value || typeof value !== 'object') continue;

        const metadata = value.metadata as { phone_number_id?: string } | undefined;
        const contacts = Array.isArray(value.contacts)
          ? (value.contacts as Array<{ wa_id?: string; profile?: { name?: string } }>)
          : [];
        const contactNameMap = new Map<string, string>();
        for (const c of contacts) {
          if (c.wa_id && c.profile?.name) {
            contactNameMap.set(normalizePhoneNumber(c.wa_id), c.profile.name);
          }
        }

        if (Array.isArray(value.messages)) {
          for (const rawMsg of value.messages as Array<Record<string, unknown>>) {
            const id = typeof rawMsg.id === 'string' ? rawMsg.id : '';
            const from = typeof rawMsg.from === 'string' ? normalizePhoneNumber(rawMsg.from) : '';
            const timestamp = typeof rawMsg.timestamp === 'string' ? rawMsg.timestamp : String(Date.now());
            const type = rawMsg.type;

            let text = '';
            if (type === 'text') {
              text = ((rawMsg.text as { body?: string } | undefined)?.body ?? '').trim();
            } else if (type === 'button') {
              text = ((rawMsg.button as { text?: string } | undefined)?.text ?? '').trim();
            } else if (type === 'interactive') {
              const interactive = rawMsg.interactive as
                | {
                    button_reply?: { title?: string };
                    list_reply?: { title?: string };
                  }
                | undefined;
              text = (
                interactive?.button_reply?.title ??
                interactive?.list_reply?.title ??
                ''
              ).trim();
            }

            if (id && from && text) {
              messages.push({
                providerMessageId: id,
                fromPhone: from,
                contactName: contactNameMap.get(from),
                text,
                timestamp,
                phoneNumberId: metadata?.phone_number_id,
              });
            }
          }
        }

        if (Array.isArray(value.statuses)) {
          for (const st of value.statuses as Array<Record<string, unknown>>) {
            const id = typeof st.id === 'string' ? st.id : '';
            const recipient =
              typeof st.recipient_id === 'string' ? normalizePhoneNumber(st.recipient_id) : '';
            const status = st.status;
            if (
              id &&
              recipient &&
              (status === 'sent' || status === 'delivered' || status === 'read' || status === 'failed')
            ) {
              statuses.push({
                providerMessageId: id,
                recipientPhone: recipient,
                status,
                timestamp: typeof st.timestamp === 'string' ? st.timestamp : String(Date.now()),
                errors: Array.isArray(st.errors) ? st.errors : undefined,
              });
            }
          }
        }
      }
    }

    return { messages, statuses };
  }

  private assertOutboundReady(): { accessToken: string; phoneNumberId: string; apiVersion: string } {
    const env = getEnv();
    if (!env.OUTBOUND_MESSAGING_ENABLED) {
      throw new AppError(
        'OUTBOUND_MESSAGING_DISABLED',
        'Outbound messaging is currently disabled by operational kill switch.',
        503,
      );
    }
    if (!isWhatsAppOutboundConfigured(env)) {
      const missing: string[] = [];
      if (!env.WHATSAPP_ACCESS_TOKEN) missing.push('WHATSAPP_ACCESS_TOKEN');
      if (!env.WHATSAPP_PHONE_NUMBER_ID) missing.push('WHATSAPP_PHONE_NUMBER_ID');
      throw new IntegrationNotConfiguredError('WhatsApp Business Cloud API', missing);
    }
    return {
      accessToken: env.WHATSAPP_ACCESS_TOKEN,
      phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
      apiVersion: env.WHATSAPP_API_VERSION,
    };
  }

  /**
   * Send a real WhatsApp text message (within an active 24h customer service window).
   * Never mocks or fabricates delivery when Meta credentials are absent.
   */
  async sendTextMessage(params: { toPhone: string; text: string }): Promise<WhatsAppSendResult> {
    const env = getEnv();
    if (env.WHATSAPP_PROVIDER === 'baileys') {
      if (!env.OUTBOUND_MESSAGING_ENABLED) {
        throw new AppError(
          'OUTBOUND_MESSAGING_DISABLED',
          'Outbound messaging is currently disabled by operational kill switch.',
          503,
        );
      }
      return sendBaileysTextMessage(params);
    }

    const { accessToken, phoneNumberId, apiVersion } = this.assertOutboundReady();
    const to = normalizePhoneNumber(params.toPhone);
    const url = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'text',
        text: {
          preview_url: true,
          body: params.text,
        },
      }),
    });

    const body = (await res.json()) as {
      messages?: Array<{ id?: string }>;
      contacts?: Array<{ wa_id?: string }>;
      error?: { message?: string; code?: number };
    };

    if (!res.ok || !body.messages?.[0]?.id) {
      throw new AppError(
        'WHATSAPP_SEND_FAILED',
        `WhatsApp Cloud API send failed (${res.status}): ${body.error?.message ?? 'Unknown Meta API error'}`,
        502,
        body,
      );
    }

    return {
      providerMessageId: body.messages[0].id,
      waId: body.contacts?.[0]?.wa_id,
    };
  }

  /**
   * Send an approved Meta WhatsApp Business template (required for business-initiated debtor outreach).
   */
  async sendTemplateMessage(params: {
    toPhone: string;
    templateName: string;
    languageCode?: string;
    bodyParameters?: string[];
  }): Promise<WhatsAppSendResult> {
    const env = getEnv();
    if (env.WHATSAPP_PROVIDER === 'baileys') {
      const p = params.bodyParameters ?? [];
      const fallbackText =
        p.length >= 5
          ? `Hello ${p[0]}, this is Veyra on behalf of ${p[1]}. You have an open balance of ${p[2]} due on ${p[3]}. Pay securely here: ${p[4]}. Reply here if you need more time, have a question, or reply STOP to opt out.`
          : `Hello, this is Veyra (${params.templateName}). ${p.join(' ')}`.trim();
      return this.sendTextMessage({ toPhone: params.toPhone, text: fallbackText });
    }

    const { accessToken, phoneNumberId, apiVersion } = this.assertOutboundReady();
    const to = normalizePhoneNumber(params.toPhone);
    const url = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;

    const components =
      params.bodyParameters && params.bodyParameters.length > 0
        ? [
            {
              type: 'body',
              parameters: params.bodyParameters.map((text) => ({ type: 'text', text })),
            },
          ]
        : undefined;

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: {
          name: params.templateName,
          language: { code: params.languageCode ?? 'en_US' },
          ...(components ? { components } : {}),
        },
      }),
    });

    const body = (await res.json()) as {
      messages?: Array<{ id?: string }>;
      contacts?: Array<{ wa_id?: string }>;
      error?: { message?: string; code?: number };
    };

    if (!res.ok || !body.messages?.[0]?.id) {
      throw new AppError(
        'WHATSAPP_TEMPLATE_SEND_FAILED',
        `WhatsApp template send failed (${res.status}): ${body.error?.message ?? 'Unknown Meta API error'}`,
        502,
        body,
      );
    }

    return {
      providerMessageId: body.messages[0].id,
      waId: body.contacts?.[0]?.wa_id,
    };
  }
}

export const whatsAppClient = new WhatsAppCloudClient();
