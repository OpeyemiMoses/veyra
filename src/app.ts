import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { AppError } from './lib/errors.js';
import { healthRoutes } from './routes/health.routes.js';
import { authRoutes } from './routes/auth.routes.js';
import { businessRoutes } from './routes/business.routes.js';
import { walletRoutes } from './routes/wallet.routes.js';
import { receivableRoutes } from './routes/receivable.routes.js';
import { paymentRoutes } from './routes/payment.routes.js';
import { treasuryRoutes } from './routes/treasury.routes.js';
import { intelligenceRoutes } from './routes/intelligence.routes.js';
import { agentRoutes } from './routes/agent.routes.js';
import { whatsappRoutes } from './routes/whatsapp.routes.js';

export function createApp() {
  const app = new Hono();

  app.use('*', cors());
  app.use('*', logger());

  // Root info
  app.get('/', (c) =>
    c.json({
      name: 'Veyra API',
      tagline: 'Intelligent revenue and treasury operator for businesses on Celo',
      version: '1.0.0',
      docs: '/api/v1/health',
    }),
  );

  // Versioned API v1
  app.route('/api/v1', healthRoutes);
  app.route('/api/v1/auth', authRoutes);
  app.route('/api/v1/businesses', businessRoutes);
  app.route('/api/v1/businesses', walletRoutes);
  app.route('/api/v1/businesses', receivableRoutes);
  app.route('/api/v1/businesses', treasuryRoutes);
  app.route('/api/v1/businesses', intelligenceRoutes);
  app.route('/api/v1/businesses', agentRoutes);
  app.route('/api/v1', paymentRoutes);
  app.route('/api/v1/webhooks', whatsappRoutes);

  app.onError((err, c) => {
    if (err instanceof AppError) {
      return c.json(
        {
          error: {
            code: err.code,
            message: err.message,
            ...(err.details !== undefined ? { details: err.details } : {}),
          },
        },
        err.statusCode as 400,
      );
    }

    console.error('[veyra-api] Unhandled error:', err);
    return c.json(
      {
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected server error occurred',
        },
      },
      500,
    );
  });

  app.notFound((c) =>
    c.json(
      {
        error: {
          code: 'NOT_FOUND',
          message: `Route ${c.req.method} ${c.req.path} not found`,
        },
      },
      404,
    ),
  );

  return app;
}
