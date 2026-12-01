import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/app.ts';

test('F5-03: GET /portal serves the customer test portal HTML', async () => {
  const app = createApp({ ping: async () => undefined });
  const res = await app.request('http://localhost/portal');
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Lots testportal/);
  assert.match(html, /customer\/v1/);
});
