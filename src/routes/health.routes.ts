import { Hono } from 'hono';
import { query } from '../db/pool.js';
import {
  getEnv,
  isWhatsAppOutboundConfigured,
  isWhatsAppWebhookVerificationConfigured,
} from '../config/env.js';
import { getCeloChainHealth } from '../integrations/celo/client.js';
import { getAltanaAppCodes, getAltanaFeeCurrencies, getAltanaNetwork } from '../integrations/altana/client.js';
import { textileFxClient } from '../integrations/textile/client.js';
import { getBaileysStatus } from '../integrations/whatsapp/baileys.js';
import { getCollectionSchedulerStatus } from '../services/scheduler.service.js';

export const healthRoutes = new Hono();

healthRoutes.get('/health', async (c) => {
  const env = getEnv();
  const dbRes = await query('SELECT NOW() AS now');
  return c.json({
    status: 'ok',
    service: 'veyra-backend',
    timestamp: dbRes.rows[0]?.now,
    integrations: {
      postgres: 'connected',
      groq: Boolean(env.GROQ_API_KEY) ? 'configured' : 'missing_key',
      celoRpc: env.CELO_RPC_URL,
      altanaChain: env.ALTANA_CHAIN,
      textileFxMode: env.TEXTILE_FX_API_KEY ? 'partner_api_key' : 'keyless_taker_proof',
      erc8004AgentId: env.ERC8004_AGENT_ID || 'not_registered_yet',
      erc8021AppCodes: ['altana', ...getAltanaAppCodes()],
      whatsappProvider: env.WHATSAPP_PROVIDER,
      whatsappOutbound: isWhatsAppOutboundConfigured(env) ? 'configured' : 'awaiting_meta_credentials',
      whatsappWebhookVerification: isWhatsAppWebhookVerificationConfigured(env)
        ? 'configured'
        : 'awaiting_app_secret',
      ...(env.WHATSAPP_PROVIDER === 'baileys'
        ? {
            whatsappBaileysStatus: getBaileysStatus().status,
            whatsappConnectedPhone: getBaileysStatus().connectedPhone,
          }
        : {}),
    },
    scheduler: getCollectionSchedulerStatus(),
  });
});

healthRoutes.get('/health/live-integrations', async (c) => {
  const [celo, textile, altanaFees] = await Promise.all([
    getCeloChainHealth(),
    textileFxClient.health(),
    getAltanaFeeCurrencies(),
  ]);
  const altanaNet = getAltanaNetwork();
  return c.json({
    celo: {
      chainId: celo.chainId,
      blockNumber: celo.blockNumber.toString(),
      rpcUrl: celo.rpcUrl,
    },
    textileFx: textile,
    altana: {
      chainId: altanaNet.chainId,
      relayUrl: altanaNet.relayUrl,
      feeCurrencies: altanaFees.currencies.map((fc) => ({
        symbol: fc.symbol,
        address: fc.address,
        decimals: fc.decimals,
      })),
    },
  });
});
