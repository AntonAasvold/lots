import { Hono } from 'hono';
import { requestId } from 'hono/request-id';
import type { SqlClient } from '@lots/identity';
import {
  createJwks,
  oidcAuthMiddleware,
  type OidcConfig,
} from './auth/oidc.ts';
import type { Ping } from './db.ts';
import { log } from './log.ts';
import { agentRoutes } from './routes/agent.ts';
import type { ListenClient } from './routes/stream.ts';

export type AppDeps = {
  ping: Ping;
  oidc?: {
    config: OidcConfig;
    db: SqlClient;
    jwks?: ReturnType<typeof createJwks>;
    verify?: Parameters<typeof oidcAuthMiddleware>[0]['verify'];
    createListenClient?: () => Promise<ListenClient>;
  };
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

  if (deps.oidc) {
    const agent = new Hono();
    agent.use(
      '*',
      oidcAuthMiddleware({
        config: deps.oidc.config,
        jwks: deps.oidc.jwks ?? createJwks(deps.oidc.config.issuer),
        db: deps.oidc.db,
        verify: deps.oidc.verify,
      }),
    );
    agent.route(
      '/',
      agentRoutes(deps.oidc.db, {
        createListenClient: deps.oidc.createListenClient,
      }),
    );
    app.route('/agent/v1', agent);
  }

  return app;
}
