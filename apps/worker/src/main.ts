import pg from 'pg';
import { deliverDueWebhooksOnce } from '@lots/integrations';
import { log } from './log.ts';
import { relayOutboxOnce } from './relay.ts';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  log('error', 'missing DATABASE_URL');
  process.exit(1);
}

const pollMs = Number(process.env.OUTBOX_POLL_MS ?? 2000);
const batchSize = Number(process.env.OUTBOX_BATCH_SIZE ?? 50);

const pool = new pg.Pool({ connectionString: databaseUrl });
const db = {
  query: (text: string, params?: unknown[]) => pool.query(text, params),
};

log('info', 'worker started', { poll_ms: pollMs, batch_size: batchSize });

let stopping = false;
let tickRunning = false;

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

const timer = setInterval(() => {
  void tick();
}, Number.isFinite(pollMs) && pollMs > 0 ? pollMs : 2000);

void tick();

function shutdown(signal: string): void {
  if (stopping) return;
  stopping = true;
  clearInterval(timer);
  log('info', 'worker shutting down', { signal });
  void pool.end().finally(() => process.exit(0));
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
