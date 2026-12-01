import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  findIdempotency,
  hashRequestBody,
  saveIdempotency,
  type IdempotencyRecord,
} from '../src/idempotency.ts';

test('F4-03: hashRequestBody is stable for the same JSON body', () => {
  const a = hashRequestBody({ subject: 'Hej', n: 1 });
  const b = hashRequestBody({ subject: 'Hej', n: 1 });
  const c = hashRequestBody({ subject: 'Hej', n: 2 });
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.match(a, /^[a-f0-9]{64}$/);
});

test('F4-03: find/save idempotency round-trip via mock sql', async () => {
  const store = new Map<string, { request_hash: string; response: unknown; created_at: Date }>();
  const db = {
    query: async (text: string, params?: unknown[]) => {
      if (text.includes('select request_hash, response')) {
        const apiClientId = String(params?.[0]);
        const key = String(params?.[1]);
        const row = store.get(`${apiClientId}:${key}`);
        if (!row) return { rows: [] };
        return { rows: [{ request_hash: row.request_hash, response: row.response }] };
      }
      if (text.includes('insert into integrations.idempotency_keys')) {
        const apiClientId = String(params?.[0]);
        const key = String(params?.[1]);
        const requestHash = String(params?.[2]);
        const response = JSON.parse(String(params?.[3])) as unknown;
        const mapKey = `${apiClientId}:${key}`;
        if (!store.has(mapKey)) {
          store.set(mapKey, { request_hash: requestHash, response, created_at: new Date() });
        }
        return { rows: [] };
      }
      throw new Error(`unexpected sql: ${text}`);
    },
  };

  const clientId = 'cli_demo';
  const key = 'idem-1';
  const hash = hashRequestBody({ a: 1 });
  await saveIdempotency(db, clientId, key, hash, 201, { id: 'tkt_1' });
  const found = (await findIdempotency(db, clientId, key)) as IdempotencyRecord;
  assert.equal(found.request_hash, hash);
  assert.equal(found.status_code, 201);
  assert.deepEqual(found.body, { id: 'tkt_1' });

  await saveIdempotency(db, clientId, key, 'otherhash', 200, { ignored: true });
  const again = await findIdempotency(db, clientId, key);
  assert.equal(again?.request_hash, hash);
  assert.deepEqual(again?.body, { id: 'tkt_1' });
});
