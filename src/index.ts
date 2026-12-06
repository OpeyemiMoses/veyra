import { serve } from '@hono/node-server';
import { getEnv } from './config/env.js';
import { createApp } from './app.js';
import {
  setBaileysInboundHandler,
  startBaileysWhatsApp,
  stopBaileysWhatsApp,
} from './integrations/whatsapp/baileys.js';
import { processInboundWhatsAppWebhookMessage } from './services/agent.service.js';
import { startCollectionScheduler, stopCollectionScheduler } from './services/scheduler.service.js';

const env = getEnv();
const app = createApp();

serve(
  {
    fetch: app.fetch,
    port: env.PORT,
  },
  (info) => {
    console.log(`Veyra backend listening on http://localhost:${info.port}`);
    startCollectionScheduler();
    if (env.WHATSAPP_PROVIDER === 'baileys') {
      setBaileysInboundHandler(processInboundWhatsAppWebhookMessage);
      void startBaileysWhatsApp();
    }
  },
);

const shutdown = () => {
  stopCollectionScheduler();
  void stopBaileysWhatsApp();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
