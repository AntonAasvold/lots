import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import { requestId } from 'hono/request-id';
import type { SqlClient } from '@lots/identity';
import type { SqlClient as IntegrationsSql } from '@lots/integrations';
import type { ObjectStore } from '@lots/storage';
import {
  createJwks,
  oidcAuthMiddleware,
  type OidcConfig,
} from './auth/oidc.ts';
import { apiKeyAuthMiddleware } from './auth/api-key.ts';
import {
  commonYaml,
  contractYamlWithBundledCommon,
  loadContractJson,
  type ContractSurface,
} from './contracts.ts';
import type { Ping } from './db.ts';
import { docsPage } from './docs.ts';
import { log } from './log.ts';
import { agentRoutes } from './routes/agent.ts';
import { customerRoutes } from './routes/customer.ts';
import { integrationRoutes } from './routes/integration.ts';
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
  integrations?: {
    db: IntegrationsSql;
  };
  /** Object storage for attachments (MinIO/S3 or Azure Blob). */
  storage?: ObjectStore;
  /** Prefill API key on /docs (local seed key). */
  docsDefaultApiKey?: string;
};

function mountOpenApi(surface: ContractSurface): Hono {
  const app = new Hono();
  app.get('/openapi.json', (c) =>
    c.body(loadContractJson(surface), 200, { 'content-type': 'application/json; charset=utf-8' }),
  );
  app.get('/openapi.yaml', (c) =>
    c.body(contractYamlWithBundledCommon(surface), 200, {
      'content-type': 'application/yaml; charset=utf-8',
    }),
  );
  return app;
}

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

  // F5-03: local demo of an external customer portal.
  app.get('/portal', (c) => {
    const html = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../../../examples/customer-portal/index.html'),
      'utf8',
    );
    return c.html(html);
  });
  app.get('/portal/', (c) => c.redirect('/portal'));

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

  // Shared $ref target for Scalar (relative ./common.yaml from surface specs).
  app.get('/contracts/common.yaml', (c) =>
    c.body(commonYaml(), 200, { 'content-type': 'application/yaml; charset=utf-8' }),
  );
  app.get('/contracts/events.yaml', (c) => {
    const yaml = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../../../contracts/events.yaml'),
      'utf8',
    );
    return c.body(yaml, 200, { 'content-type': 'application/yaml; charset=utf-8' });
  });
  // Also expose common next to each surface so ./common.yaml resolves from openapi.yaml URLs.
  app.get('/agent/v1/common.yaml', (c) =>
    c.body(commonYaml(), 200, { 'content-type': 'application/yaml; charset=utf-8' }),
  );
  app.get('/api/v1/common.yaml', (c) =>
    c.body(commonYaml(), 200, { 'content-type': 'application/yaml; charset=utf-8' }),
  );
  app.get('/customer/v1/common.yaml', (c) =>
    c.body(commonYaml(), 200, { 'content-type': 'application/yaml; charset=utf-8' }),
  );

  app.get('/docs', (c) => {
    const html = docsPage({
      sources: [
        { url: '/agent/v1/openapi.yaml', title: 'Agent API' },
        { url: '/api/v1/openapi.yaml', title: 'Integrations API' },
        { url: '/customer/v1/openapi.yaml', title: 'Customer API' },
      ],
      defaultApiKey: deps.docsDefaultApiKey,
    });
    return c.html(html);
  });

  const agent = new Hono();
  agent.route('/', mountOpenApi('agent'));
  if (deps.oidc) {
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
        storage: deps.storage,
      }),
    );
  }
  app.route('/agent/v1', agent);

  const api = new Hono();
  api.route('/', mountOpenApi('api'));
  if (deps.integrations) {
    api.use('*', apiKeyAuthMiddleware({ db: deps.integrations.db }));
    api.route('/', integrationRoutes(deps.integrations.db, { storage: deps.storage }));
  }
  app.route('/api/v1', api);

  const customer = new Hono();
  customer.route('/', mountOpenApi('customer'));
  if (deps.integrations) {
    customer.use('*', apiKeyAuthMiddleware({ db: deps.integrations.db }));
    customer.route('/', customerRoutes(deps.integrations.db, { storage: deps.storage }));
  }
  app.route('/customer/v1', customer);

  return app;
}
