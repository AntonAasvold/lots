import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { pingFromDatabaseUrl } from './db.ts';
import { log } from './log.ts';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  log('error', 'missing DATABASE_URL');
  process.exit(1);
}

const port = Number(process.env.API_PORT ?? process.env.PORT ?? 18080);
const hostname = process.env.API_HOST ?? '127.0.0.1';
const app = createApp({ ping: pingFromDatabaseUrl(databaseUrl) });

const server = serve({ port, hostname, fetch: app.fetch }, (info) => {
  log('info', 'api listening', { host: hostname, port: info.port });
});

let stopping = false;
function shutdown(signal: string): void {
  if (stopping) return;
  stopping = true;
  log('info', 'api shutting down', { signal });
  server.close(() => process.exit(0));
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
