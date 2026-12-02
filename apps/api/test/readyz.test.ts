import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/app.ts';

test('F0-04: /readyz returns 200 when the database ping succeeds', async () => {
  const app = createApp({
    ping: async () => undefined,
  });
  const res = await app.request('http://localhost/readyz');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-request-id') !== null, true);
  assert.deepEqual(await res.json(), { status: 'ready' });
});

test('F0-04: /readyz returns 503 when the database ping fails', async () => {
  const app = createApp({
    ping: async () => {
      throw new Error('connection refused');
    },
  });
  const res = await app.request('http://localhost/readyz');
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { status: 'not_ready' });
});

test('F0-04: /healthz is always 200', async () => {
  const app = createApp({
    ping: async () => {
      throw new Error('unused');
    },
  });
  const res = await app.request('http://localhost/healthz');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'ok' });
});
