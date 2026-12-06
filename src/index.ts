import { serve } from '@hono/node-server';
import { getEnv } from './config/env.js';
import { createApp } from './app.js';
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
  },
);

process.on('SIGTERM', stopCollectionScheduler);
process.on('SIGINT', stopCollectionScheduler);
