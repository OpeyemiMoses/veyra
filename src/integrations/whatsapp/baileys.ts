import crypto from 'node:crypto';
import makeWASocket, {
  Browsers,
  BufferJSON,
  DisconnectReason,
  fetchLatestBaileysVersion,
  initAuthCreds,
  proto,
  type AuthenticationCreds,
  type AuthenticationState,
  type SignalDataTypeMap,
  type WASocket,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';
import { query } from '../../db/pool.js';
import { normalizePhoneNumber } from '../../lib/crypto.js';
import { AppError } from '../../lib/errors.js';
import type { WhatsAppInboundMessage, WhatsAppSendResult } from './client.js';

export type BaileysConnectionStatus = 'disabled' | 'connecting' | 'qr_ready' | 'connected' | 'disconnected';

export interface BaileysStatusSnapshot {
  status: BaileysConnectionStatus;
  connectedPhone: string | null;
  qrDataUrl: string | null;
  lastError: string | null;
  updatedAt: string;
}

type InboundHandler = (msg: WhatsAppInboundMessage) => Promise<unknown>;

let sock: WASocket | null = null;
let status: BaileysConnectionStatus = 'disabled';
let connectedPhone: string | null = null;
let qrDataUrl: string | null = null;
let lastError: string | null = null;
let updatedAt = new Date().toISOString();
let stopped = false;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let inboundHandler: InboundHandler | null = null;

function setStatus(next: BaileysConnectionStatus, err?: string | null) {
  status = next;
  if (err !== undefined) lastError = err;
  updatedAt = new Date().toISOString();
}

export function setBaileysInboundHandler(handler: InboundHandler): void {
  inboundHandler = handler;
}

export function getBaileysStatus(): BaileysStatusSnapshot {
  return {
    status,
    connectedPhone,
    qrDataUrl,
    lastError,
    updatedAt,
  };
}

async function ensureAuthTable(): Promise<void> {
  await query(`
    CREATE TABLE IF NOT EXISTS baileys_auth_state (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function clearPostgresAuthState(): Promise<void> {
  await ensureAuthTable();
  await query('DELETE FROM baileys_auth_state');
}

async function usePostgresAuthState(): Promise<{
  state: AuthenticationState;
  saveCreds: () => Promise<void>;
}> {
  await ensureAuthTable();

  const credsRes = await query<{ value_json: string }>(
    'SELECT value_json FROM baileys_auth_state WHERE key = $1',
    ['creds'],
  );
  const creds: AuthenticationCreds = credsRes.rows[0]
    ? (JSON.parse(credsRes.rows[0].value_json, BufferJSON.reviver) as AuthenticationCreds)
    : initAuthCreds();

  const saveCreds = async () => {
    await query(
      `INSERT INTO baileys_auth_state (key, value_json, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET value_json = EXCLUDED.value_json, updated_at = NOW()`,
      ['creds', JSON.stringify(creds, BufferJSON.replacer)],
    );
  };

  return {
    state: {
      creds,
      keys: {
        get: async <T extends keyof SignalDataTypeMap>(type: T, ids: string[]) => {
          const result: { [id: string]: SignalDataTypeMap[T] } = {};
          if (ids.length === 0) return result;
          const dbKeys = ids.map((id) => `${type}:${id}`);
          const rows = await query<{ key: string; value_json: string }>(
            'SELECT key, value_json FROM baileys_auth_state WHERE key = ANY($1::text[])',
            [dbKeys],
          );
          const prefix = `${type}:`;
          for (const row of rows.rows) {
            const id = row.key.slice(prefix.length);
            let val = JSON.parse(row.value_json, BufferJSON.reviver);
            if (type === 'app-state-sync-key' && val) {
              val = proto.Message.AppStateSyncKeyData.fromObject(val);
            }
            result[id] = val as SignalDataTypeMap[T];
          }
          return result;
        },
        set: async (data) => {
          for (const category of Object.keys(data) as Array<keyof SignalDataTypeMap>) {
            const entries = data[category];
            if (!entries) continue;
            for (const [id, value] of Object.entries(entries)) {
              const dbKey = `${category}:${id}`;
              if (value) {
                await query(
                  `INSERT INTO baileys_auth_state (key, value_json, updated_at)
                   VALUES ($1, $2, NOW())
                   ON CONFLICT (key) DO UPDATE SET value_json = EXCLUDED.value_json, updated_at = NOW()`,
                  [dbKey, JSON.stringify(value, BufferJSON.replacer)],
                );
              } else {
                await query('DELETE FROM baileys_auth_state WHERE key = $1', [dbKey]);
              }
            }
          }
        },
      },
    },
    saveCreds,
  };
}

function extractMessageText(message: proto.IMessage | null | undefined): string {
  if (!message) return '';
  if (message.conversation) return message.conversation.trim();
  if (message.extendedTextMessage?.text) return message.extendedTextMessage.text.trim();
  if (message.buttonsResponseMessage?.selectedDisplayText) {
    return message.buttonsResponseMessage.selectedDisplayText.trim();
  }
  if (message.listResponseMessage?.title) return message.listResponseMessage.title.trim();
  if (message.imageMessage?.caption) return message.imageMessage.caption.trim();
  if (message.documentMessage?.caption) return message.documentMessage.caption.trim();
  return '';
}

function jidToPhone(jid: string | null | undefined): string {
  if (!jid) return '';
  const userPart = jid.split('@')[0]?.split(':')[0] ?? '';
  return normalizePhoneNumber(userPart);
}

export async function startBaileysWhatsApp(): Promise<void> {
  stopped = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  setStatus('connecting', null);
  try {
    const { state, saveCreds } = await usePostgresAuthState();
    const { version } = await fetchLatestBaileysVersion();

    const socket = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: 'silent' }),
      browser: Browsers.ubuntu('Veyra'),
      syncFullHistory: false,
      markOnlineOnConnect: false,
    });
    sock = socket;

    socket.ev.on('creds.update', () => {
      void saveCreds();
    });

    socket.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          qrDataUrl = await QRCode.toDataURL(qr, { width: 280, margin: 2 });
          connectedPhone = null;
          setStatus('qr_ready', null);
          console.log('[baileys] QR ready for scanning in Settings');
        } catch (err) {
          setStatus('disconnected', err instanceof Error ? err.message : 'Failed to render QR');
        }
      }

      if (connection === 'open') {
        qrDataUrl = null;
        connectedPhone = jidToPhone(socket.user?.id);
        setStatus('connected', null);
        console.log(`[baileys] Connected to WhatsApp as +${connectedPhone}`);
      }

      if (connection === 'close') {
        const statusCode = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)
          ?.output?.statusCode;
        const loggedOut = statusCode === DisconnectReason.loggedOut;
        const reasonText =
          (lastDisconnect?.error as Error | undefined)?.message ?? `Closed (code ${statusCode ?? 'unknown'})`;
        sock = null;
        connectedPhone = null;
        setStatus('disconnected', reasonText);

        if (stopped) return;

        if (loggedOut) {
          console.warn('[baileys] Logged out — clearing Postgres auth state and generating fresh QR');
          await clearPostgresAuthState();
        }
        reconnectTimer = setTimeout(() => {
          void startBaileysWhatsApp();
        }, 3000);
        reconnectTimer.unref?.();
      }
    });

    socket.ev.on('messages.upsert', async (event) => {
      if (event.type !== 'notify') return;
      for (const msg of event.messages) {
        if (!msg.message || msg.key.fromMe) continue;
        const remoteJid = msg.key.remoteJid ?? '';
        if (!remoteJid || remoteJid.endsWith('@g.us') || remoteJid === 'status@broadcast') continue;

        const text = extractMessageText(msg.message);
        if (!text) continue;

        const altJid = (msg.key as { remoteJidAlt?: string }).remoteJidAlt;
        const fromPhone = jidToPhone(
          altJid && altJid.endsWith('@s.whatsapp.net') ? altJid : remoteJid,
        );
        if (!fromPhone) continue;

        const inbound: WhatsAppInboundMessage = {
          providerMessageId: msg.key.id || crypto.randomUUID(),
          fromPhone,
          contactName: msg.pushName ?? undefined,
          text,
          timestamp: String(msg.messageTimestamp ?? Math.floor(Date.now() / 1000)),
        };

        if (inboundHandler) {
          try {
            await inboundHandler(inbound);
          } catch (err) {
            console.error('[baileys] Inbound handler error:', err instanceof Error ? err.message : err);
          }
        }
      }
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setStatus('disconnected', msg);
    console.error('[baileys] Startup error:', msg);
    if (!stopped) {
      reconnectTimer = setTimeout(() => {
        void startBaileysWhatsApp();
      }, 5000);
      reconnectTimer.unref?.();
    }
  }
}

export async function stopBaileysWhatsApp(): Promise<void> {
  stopped = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (sock) {
    try {
      sock.end(undefined);
    } catch {
      // ignore close errors
    }
    sock = null;
  }
}

export async function resetBaileysSession(): Promise<void> {
  await stopBaileysWhatsApp();
  await clearPostgresAuthState();
  qrDataUrl = null;
  connectedPhone = null;
  await startBaileysWhatsApp();
}

export async function sendBaileysTextMessage(params: {
  toPhone: string;
  text: string;
}): Promise<WhatsAppSendResult> {
  if (!sock || status !== 'connected') {
    throw new AppError(
      'WHATSAPP_NOT_CONNECTED',
      'WhatsApp (Baileys) is not linked yet. Open Settings and scan the QR code with your spare WhatsApp phone.',
      503,
    );
  }

  const digits = normalizePhoneNumber(params.toPhone);
  if (!digits || digits.length < 7) {
    throw new AppError('INVALID_WHATSAPP_PHONE', `Invalid recipient phone number: ${params.toPhone}`, 400);
  }

  const jid = `${digits}@s.whatsapp.net`;
  const sent = await sock.sendMessage(jid, { text: params.text });
  return {
    providerMessageId: sent?.key?.id ?? crypto.randomUUID(),
    waId: digits,
  };
}
