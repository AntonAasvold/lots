import { log } from './log.ts';

log('info', 'worker started');

let stopping = false;
function shutdown(signal: string): void {
  if (stopping) return;
  stopping = true;
  log('info', 'worker shutting down', { signal });
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Keep the process alive until a signal arrives.
setInterval(() => {
  // heartbeat placeholder for future outbox polling
}, 60_000).unref();
