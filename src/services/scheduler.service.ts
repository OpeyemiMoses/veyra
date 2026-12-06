import { query } from '../db/pool.js';
import { getEnv, isWhatsAppOutboundConfigured } from '../config/env.js';
import { runAutonomousCollectionSweep } from './messaging.service.js';

export interface SchedulerSweepSummary {
  businessesChecked: number;
  totalSent: number;
  totalSkipped: number;
  errors: number;
}

export interface CollectionSchedulerStatus {
  enabled: boolean;
  intervalMinutes: number;
  running: boolean;
  lastRunAt: string | null;
  lastSummary: SchedulerSweepSummary | null;
}

let timer: ReturnType<typeof setInterval> | null = null;
let running = false;
let lastRunAt: string | null = null;
let lastSummary: SchedulerSweepSummary | null = null;

/**
 * Returns live runtime status and telemetry for the background collection sweep scheduler.
 */
export function getCollectionSchedulerStatus(): CollectionSchedulerStatus {
  const env = getEnv();
  return {
    enabled: env.COLLECTION_SWEEP_INTERVAL_MINUTES > 0,
    intervalMinutes: env.COLLECTION_SWEEP_INTERVAL_MINUTES,
    running,
    lastRunAt,
    lastSummary,
  };
}

/**
 * Runs one scheduled collection sweep pass across all active, unpaused business workspaces.
 * Each business still enforces its own quiet hours, cooldown, reminder caps, and opt-outs deterministically.
 */
export async function runScheduledSweepCycle(): Promise<SchedulerSweepSummary | null> {
  const env = getEnv();
  if (!env.OUTBOUND_MESSAGING_ENABLED || !isWhatsAppOutboundConfigured(env)) {
    return null;
  }
  if (running) {
    return null;
  }

  running = true;
  const summary: SchedulerSweepSummary = {
    businessesChecked: 0,
    totalSent: 0,
    totalSkipped: 0,
    errors: 0,
  };

  try {
    const bizRes = await query<{ id: string }>(
      `SELECT id FROM businesses WHERE agent_paused = FALSE ORDER BY created_at ASC`,
    );

    for (const row of bizRes.rows) {
      summary.businessesChecked += 1;
      try {
        const res = await runAutonomousCollectionSweep({
          businessId: row.id,
          actorId: 'system-scheduler',
          actorType: 'agent',
          maxMessages: 10,
        });
        summary.totalSent += res.sent.length;
        summary.totalSkipped += res.skipped.length;
      } catch (err) {
        summary.errors += 1;
        console.error(
          `[scheduler] Collection sweep error for business ${row.id}:`,
          err instanceof Error ? err.message : err,
        );
      }
    }

    lastRunAt = new Date().toISOString();
    lastSummary = summary;
    return summary;
  } finally {
    running = false;
  }
}

/**
 * Starts the periodic background collection sweep timer when COLLECTION_SWEEP_INTERVAL_MINUTES > 0.
 */
export function startCollectionScheduler(): void {
  const env = getEnv();
  const minutes = env.COLLECTION_SWEEP_INTERVAL_MINUTES;
  if (minutes <= 0 || timer) {
    return;
  }

  timer = setInterval(() => {
    void runScheduledSweepCycle();
  }, minutes * 60_000);
  timer.unref?.();
  console.log(`Veyra collection sweep scheduler enabled (every ${minutes} minute(s))`);
}

/**
 * Stops the background collection sweep timer cleanly on shutdown.
 */
export function stopCollectionScheduler(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
