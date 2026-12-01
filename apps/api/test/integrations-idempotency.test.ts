import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Hono } from 'hono';
import { requestId } from 'hono/request-id';
import { hashApiKey, hashRequestBody } from '@lots/integrations';
import { apiKeyAuthMiddleware } from '../src/auth/api-key.ts';
import {
  requireIdempotencyKeyMiddleware,
  respondIdempotent,
} from '../src/auth/integrations-idempotency.ts';
import { createApp } from '../src/app.ts';

const rawKey = 'tk_live_seed_lotsdemo-secret-value';
const keyHash = hashApiKey(rawKey);

function mockIntegrationsDb() {
  const store = new Map<string, { request_hash: string; response: unknown }>();
  return {
    store,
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
                key_hash: keyHash,
                scopes: ['tickets:write'],
                default_group_id: null,
                active: true,
                last_used_at: null,
              },
            ],
          };
        }
        if (text.includes('update integrations.api_clients set last_used_at')) {
          return { rows: [] };
        }
        if (text.includes('select request_hash, response')) {
          const row = store.get(`${params?.[0]}:${params?.[1]}`);
          return { rows: row ? [{ request_hash: row.request_hash, response: row.response }] : [] };
        }
        if (text.includes('insert into integrations.idempotency_keys')) {
          const mapKey = `${params?.[0]}:${params?.[1]}`;
          if (!store.has(mapKey)) {
            store.set(mapKey, {
              request_hash: String(params?.[2]),
              response: JSON.parse(String(params?.[3])),
            });
          }
          return { rows: [] };
        }
        throw new Error(`unexpected sql: ${text}`);
      },
    },
  };
}

test('F4-03: POST without Idempotency-Key returns 400', async () => {
  const mock = mockIntegrationsDb();
  const tiny = new Hono();
  tiny.use('*', requestId());
  tiny.use('*', apiKeyAuthMiddleware({ db: mock.db, skipTouch: true }));
  tiny.use('*', requireIdempotencyKeyMiddleware());
  tiny.post('/x', (c) => c.json({ ok: true }, 201));

  const res = await tiny.request('http://localhost/x', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${rawKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ a: 1 }),
  });
  assert.equal(res.status, 400);
});

test('F4-03: same Idempotency-Key + body replays response', async () => {
  const mock = mockIntegrationsDb();
  let runs = 0;
  const tiny = new Hono();
  tiny.use('*', requestId());
  tiny.use('*', apiKeyAuthMiddleware({ db: mock.db, skipTouch: true }));
  tiny.use('*', requireIdempotencyKeyMiddleware());
  tiny.post('/x', async (c) => {
    const body = await c.req.json();
    return respondIdempotent(c, {
      db: mock.db,
      body,
      run: async () => {
        runs += 1;
        return { status: 201, body: { created: true, n: runs } };
      },
    });
  });

  const headers = {
    Authorization: `Bearer ${rawKey}`,
    'Content-Type': 'application/json',
    'Idempotency-Key': 'k-same',
  };
  const body = JSON.stringify({ subject: 'Hej' });
  const first = await tiny.request('http://localhost/x', { method: 'POST', headers, body });
  const second = await tiny.request('http://localhost/x', { method: 'POST', headers, body });
  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  assert.deepEqual(await first.json(), { created: true, n: 1 });
  assert.deepEqual(await second.json(), { created: true, n: 1 });
  assert.equal(runs, 1);
  assert.equal(mock.store.size, 1);
  const stored = [...mock.store.values()][0]!;
  assert.equal(stored.request_hash, hashRequestBody({ subject: 'Hej' }));
});

test('F4-03: same Idempotency-Key with different body returns 409', async () => {
  const mock = mockIntegrationsDb();
  const tiny = new Hono();
  tiny.use('*', requestId());
  tiny.use('*', apiKeyAuthMiddleware({ db: mock.db, skipTouch: true }));
  tiny.use('*', requireIdempotencyKeyMiddleware());
  tiny.post('/x', async (c) => {
    const body = await c.req.json();
    return respondIdempotent(c, {
      db: mock.db,
      body,
      run: async () => ({ status: 201, body: { ok: true } }),
    });
  });

  const headers = {
    Authorization: `Bearer ${rawKey}`,
    'Content-Type': 'application/json',
    'Idempotency-Key': 'k-conflict',
  };
  assert.equal(
    (
      await tiny.request('http://localhost/x', {
        method: 'POST',
        headers,
        body: JSON.stringify({ a: 1 }),
      })
    ).status,
    201,
  );
  const conflict = await tiny.request('http://localhost/x', {
    method: 'POST',
    headers,
    body: JSON.stringify({ a: 2 }),
  });
  assert.equal(conflict.status, 409);
  const problemBody = (await conflict.json()) as { title: string };
  assert.match(problemBody.title, /Conflict/i);
});

test('F4-03: GET /whoami still works without Idempotency-Key', async () => {
  const mock = mockIntegrationsDb();
  const app = createApp({
    ping: async () => undefined,
    integrations: { db: mock.db },
  });
  const res = await app.request('http://localhost/api/v1/whoami', {
    headers: { Authorization: `Bearer ${rawKey}` },
  });
  assert.equal(res.status, 200);
});
