import { Hono } from 'hono';
import { z } from 'zod';
import { DENOMINATIONS } from '../config/assets.js';
import { parseDecimalToUnits } from '../lib/money.js';
import {
  createObligation,
  getCashflowBriefing,
  type ForecastHorizon,
  type ForecastScenario,
} from '../services/forecast.service.js';
import { calculateCollectionPriorities } from '../services/receivable.service.js';
import {
  requireAuth,
  requireBusinessAccess,
  type AppVariables,
} from '../middleware/auth.middleware.js';
import { ValidationError } from '../lib/errors.js';

export const intelligenceRoutes = new Hono<{ Variables: AppVariables }>();

intelligenceRoutes.use('*', requireAuth);

intelligenceRoutes.get('/:businessId/forecast', requireBusinessAccess(), async (c) => {
  const horizon = (c.req.query('horizon') ?? '30d') as ForecastHorizon;
  const scenario = (c.req.query('scenario') ?? 'expected') as ForecastScenario;
  if (!['today', '7d', '30d', '90d'].includes(horizon)) {
    throw new ValidationError('horizon must be today, 7d, 30d, or 90d');
  }
  if (!['conservative', 'expected', 'optimistic'].includes(scenario)) {
    throw new ValidationError('scenario must be conservative, expected, or optimistic');
  }
  const briefing = await getCashflowBriefing(c.get('businessId'), { horizon, scenario });
  return c.json({ forecast: briefing });
});

intelligenceRoutes.get('/:businessId/briefing', requireBusinessAccess(), async (c) => {
  const [forecast, priorities] = await Promise.all([
    getCashflowBriefing(c.get('businessId'), { horizon: '30d', scenario: 'expected' }),
    calculateCollectionPriorities(c.get('businessId')),
  ]);
  return c.json({
    briefing: {
      ...forecast,
      topCollectionPriorities: priorities.slice(0, 5),
    },
  });
});

intelligenceRoutes.get('/:businessId/priority', requireBusinessAccess(), async (c) => {
  const priorities = await calculateCollectionPriorities(c.get('businessId'));
  return c.json({ priorities });
});

intelligenceRoutes.post(
  '/:businessId/obligations',
  requireBusinessAccess(['owner', 'operator']),
  async (c) => {
    const body = z
      .object({
        description: z.string().min(2).max(200),
        amount: z.string().min(1),
        denomination: z.enum(['NGN', 'USD']),
        dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      })
      .safeParse(await c.req.json());
    if (!body.success) throw new ValidationError('Invalid obligation payload', body.error.issues);

    const amountMinor = parseDecimalToUnits(
      body.data.amount,
      DENOMINATIONS[body.data.denomination].minorDecimals,
    );
    const obligation = await createObligation({
      businessId: c.get('businessId'),
      description: body.data.description,
      amountMinor,
      denomination: body.data.denomination,
      dueDate: body.data.dueDate,
    });
    return c.json({ obligation }, 201);
  },
);
