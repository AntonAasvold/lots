import pg from 'pg';
import { deliverDueWebhooksOnce } from '@lots/integrations';
import { runScheduledJobsOnce } from './jobs.ts';
import { log } from './log.ts';
import { relayOutboxOnce } from './relay.ts';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  log('error', 'missing DATABASE_URL');
  process.exit(1);
}

const pollMs = Number(process.env.OUTBOX_POLL_MS ?? 2000);
const batchSize = Number(process.env.OUTBOX_BATCH_SIZE ?? 50);
const jobsPollMs = Number(process.env.JOBS_POLL_MS ?? 60_000);
const resolvedDays = Number(process.env.RESOLVED_AUTO_CLOSE_DAYS ?? 7);
const idempotencyMaxAgeHours = Number(process.env.IDEMPOTENCY_MAX_AGE_HOURS ?? 24);

const pool = new pg.Pool({ connectionString: databaseUrl });
const db = {
  query: (text: string, params?: unknown[]) => pool.query(text, params),
};

log('info', 'worker started', {
  poll_ms: pollMs,
  batch_size: batchSize,
  jobs_poll_ms: jobsPollMs,
  resolved_auto_close_days: resolvedDays,
  idempotency_max_age_hours: idempotencyMaxAgeHours,
});

let stopping = false;
let tickRunning = false;
let jobsRunning = false;

async function tick(): Promise<void> {
  if (stopping || tickRunning) return;
  tickRunning = true;
  try {
    const relay = await relayOutboxOnce(db, batchSize);
    if (relay.processed > 0) {
      log('info', 'outbox relay', relay);
    }
    const delivery = await deliverDueWebhooksOnce(db, { limit: batchSize });
    if (delivery.delivered + delivery.pending + delivery.failed > 0) {
      log('info', 'webhook delivery', delivery);
    }
  } catch (err) {
    log('error', 'worker tick failed', {
      error: err instanceof Error ? err.message : String(err),
    });
  } finally {
    tickRunning = false;
  }
}

async function jobsTick(): Promise<void> {
  if (stopping || jobsRunning) return;
  jobsRunning = true;
  try {
    const result = await runScheduledJobsOnce(db, {
      resolvedDays: Number.isFinite(resolvedDays) && resolvedDays > 0 ? resolvedDays : 7,
      idempotencyMaxAgeHours:
        Number.isFinite(idempotencyMaxAgeHours) && idempotencyMaxAgeHours > 0
          ? idempotencyMaxAgeHours
          : 24,
      batchSize,
    });
    if (
      result.auto_closed + result.purged_ticket_keys + result.purged_integration_keys >
      0
    ) {
      log('info', 'scheduled jobs', result);
    }
  } catch (err) {
    log('error', 'scheduled jobs failed', {
      error: err instanceof Error ? err.message : String(err),
    });
  } finally {
    jobsRunning = false;
  }
}

const timer = setInterval(() => {
  void tick();
}, Number.isFinite(pollMs) && pollMs > 0 ? pollMs : 2000);

const jobsTimer = setInterval(
  () => {
    void jobsTick();
  },
  Number.isFinite(jobsPollMs) && jobsPollMs > 0 ? jobsPollMs : 60_000,
);

void tick();
void jobsTick();

function shutdown(signal: string): void {
  if (stopping) return;
  stopping = true;
  clearInterval(timer);
  clearInterval(jobsTimer);
  log('info', 'worker shutting down', { signal });
  void pool.end().finally(() => process.exit(0));
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
