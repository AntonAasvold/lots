import { serve } from '@hono/node-server';
import { objectStoreFromEnv } from '@lots/storage';
import pg from 'pg';
import { createApp } from './app.ts';
import { createJwks } from './auth/oidc.ts';
import { pingFromDatabaseUrl } from './db.ts';
import { log } from './log.ts';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  log('error', 'missing DATABASE_URL');
  process.exit(1);
}

const oidcIssuer = process.env.OIDC_ISSUER;
const oidcAudience = process.env.OIDC_AUDIENCE ?? 'lots-api';
if (!oidcIssuer) {
  log('error', 'missing OIDC_ISSUER');
  process.exit(1);
}

const port = Number(process.env.API_PORT ?? process.env.PORT ?? 18080);
const hostname = process.env.API_HOST ?? '127.0.0.1';

const pool = new pg.Pool({ connectionString: databaseUrl });
const sql = {
  query: (text: string, params?: unknown[]) => pool.query(text, params),
};
const storage = objectStoreFromEnv(process.env);
if (!storage) {
  log('warn', 'object storage not configured; attachment uploads will return 503');
}

const app = createApp({
  ping: pingFromDatabaseUrl(databaseUrl),
  oidc: {
    config: { issuer: oidcIssuer, audience: oidcAudience },
    jwks: createJwks(oidcIssuer),
    db: sql,
    createListenClient: async () => {
      const client = new pg.Client({ connectionString: databaseUrl });
      await client.connect();
      return client;
    },
  },
  integrations: { db: sql },
  storage: storage ?? undefined,
  docsDefaultApiKey: process.env.DOCS_DEFAULT_API_KEY,
});

const server = serve({ port, hostname, fetch: app.fetch }, (info) => {
  log('info', 'api listening', { host: hostname, port: info.port });
  log('info', 'api docs', { docs: `http://${hostname}:${info.port}/docs` });
});

let stopping = false;
function shutdown(signal: string): void {
  if (stopping) return;
  stopping = true;
  log('info', 'api shutting down', { signal });
  server.close(() => {
    void pool.end().finally(() => process.exit(0));
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
