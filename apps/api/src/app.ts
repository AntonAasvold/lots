import { Hono } from 'hono';
import { requestId } from 'hono/request-id';
import type { Ping } from './db.ts';
import { log } from './log.ts';

export type AppDeps = {
  ping: Ping;
};

export function createApp(deps: AppDeps): Hono {
  const app = new Hono();

  app.use('*', requestId());

  app.use('*', async (c, next) => {
    const started = Date.now();
    await next();
    log('info', 'request', {
      request_id: c.get('requestId'),
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      duration_ms: Date.now() - started,
    });
  });

  app.get('/healthz', (c) => c.json({ status: 'ok' }));

  app.get('/readyz', async (c) => {
    try {
      await deps.ping();
      return c.json({ status: 'ready' }, 200);
    } catch (err) {
      log('warn', 'readiness check failed', {
        request_id: c.get('requestId'),
        error: err instanceof Error ? err.message : String(err),
      });
      return c.json({ status: 'not_ready' }, 503);
    }
  });

  return app;
}
