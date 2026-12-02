import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { createRateLimiter, hashApiKey } from '@lots/integrations';
import { createApp } from '../src/app.ts';

const rawKey = 'tk_live_seed_lotsdemo-secret-value';
const keyHash = hashApiKey(rawKey);

function mockDb(opts?: { active?: boolean; hash?: string }) {
  const active = opts?.active ?? true;
  const hash = opts?.hash ?? keyHash;
  let touched = false;
  return {
    touched: () => touched,
    db: {
      query: async (text: string, params?: unknown[]) => {
        if (text.includes('from integrations.api_clients') && text.includes('key_prefix')) {
          if (params?.[0] !== 'seed') return { rows: [] };
          return {
            rows: [
              {
                id: 'cli_seedportal0000000000000000001',
                name: 'Exempelportal',
                key_prefix: 'seed',
                key_hash: hash,
                scopes: ['tickets:read', 'tickets:write'],
                default_group_id: 'grp_seedsupport000000000000000001',
                active,
                last_used_at: null,
              },
            ],
          };
        }
        if (text.includes('update integrations.api_clients set last_used_at')) {
          touched = true;
          return { rows: [] };
        }
        throw new Error(`unexpected sql: ${text}`);
      },
    },
  };
}

test('F4-02: GET /api/v1/whoami accepts a valid API key', async () => {
  const mock = mockDb();
  const app = createApp({
    ping: async () => undefined,
    integrations: { db: mock.db },
  });
  const res = await app.request('http://localhost/api/v1/whoami', {
    headers: { Authorization: `Bearer ${rawKey}` },
  });
  assert.equal(res.status, 200);
  const body = (await res.json()) as { id: string; scopes: string[] };
  assert.equal(body.id, 'cli_seedportal0000000000000000001');
  assert.ok(body.scopes.includes('tickets:read'));
  assert.equal(mock.touched(), true);
});

test('F4-02: invalid API key returns 401', async () => {
  const mock = mockDb({ hash: createHash('sha256').update('other').digest('hex') });
  const app = createApp({
    ping: async () => undefined,
    integrations: { db: mock.db },
  });
  const res = await app.request('http://localhost/api/v1/whoami', {
    headers: { Authorization: `Bearer ${rawKey}` },
  });
  assert.equal(res.status, 401);
});

test('F4-02: inactive client returns 401', async () => {
  const mock = mockDb({ active: false });
  const app = createApp({
    ping: async () => undefined,
    integrations: { db: mock.db },
  });
  const res = await app.request('http://localhost/api/v1/whoami', {
    headers: { Authorization: `Bearer ${rawKey}` },
  });
  assert.equal(res.status, 401);
});

test('NFR-06: rate limit returns 429 with Retry-After', async () => {
  const mock = mockDb();
  const t = 5_000_000;
  const limiter = createRateLimiter({ limit: 2, windowMs: 60_000, now: () => t });
  const { apiKeyAuthMiddleware } = await import('../src/auth/api-key.ts');
  const { Hono } = await import('hono');
  const { requestId } = await import('hono/request-id');
  const tiny = new Hono();
  tiny.use('*', requestId());
  tiny.use('*', apiKeyAuthMiddleware({ db: mock.db, limiter, skipTouch: true }));
  tiny.get('/x', (c) => c.json({ ok: true }));

  assert.equal((await tiny.request('http://localhost/x', { headers: { Authorization: `Bearer ${rawKey}` } })).status, 200);
  assert.equal((await tiny.request('http://localhost/x', { headers: { Authorization: `Bearer ${rawKey}` } })).status, 200);
  const limited = await tiny.request('http://localhost/x', {
    headers: { Authorization: `Bearer ${rawKey}` },
  });
  assert.equal(limited.status, 429);
  assert.ok(limited.headers.get('Retry-After'));
});

test('F4-01/F4-02: OpenAPI contracts are public on each surface', async () => {
  const mock = mockDb();
  const app = createApp({
    ping: async () => undefined,
    integrations: { db: mock.db },
  });
  const agent = await app.request('http://localhost/agent/v1/openapi.json');
  assert.equal(agent.status, 200);
  const agentDoc = (await agent.json()) as { info: { title: string } };
  assert.match(agentDoc.info.title, /Agent/i);

  const api = await app.request('http://localhost/api/v1/openapi.json');
  assert.equal(api.status, 200);
  const apiDoc = (await api.json()) as { info: { title: string } };
  assert.match(apiDoc.info.title, /Integrations/i);

  const yaml = await app.request('http://localhost/api/v1/openapi.yaml');
  assert.equal(yaml.status, 200);
  assert.match(await yaml.text(), /Integrations API/);

  const customer = await app.request('http://localhost/customer/v1/openapi.json');
  assert.equal(customer.status, 200);
  const customerDoc = (await customer.json()) as { info: { title: string } };
  assert.match(customerDoc.info.title, /Customer/i);

  const docs = await app.request('http://localhost/docs');
  assert.equal(docs.status, 200);
  const html = await docs.text();
  assert.match(html, /Scalar\.createApiReference/);
  assert.match(html, /\/api\/v1\/openapi\.yaml/);
  assert.match(html, /\/customer\/v1\/openapi\.yaml/);
});
