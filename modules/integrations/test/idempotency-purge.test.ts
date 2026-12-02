import assert from 'node:assert/strict';
import { test } from 'node:test';
import { purgeExpiredIdempotencyKeys, type SqlClient } from '../src/index.ts';

test('F6-05: purgeExpiredIdempotencyKeys deletes rows older than max age', async () => {
  let cutoff: string | undefined;
  const client: SqlClient = {
    query: async (text, params) => {
      assert.match(text, /delete from integrations\.idempotency_keys/);
      cutoff = String(params?.[0]);
      return { rows: [], rowCount: 2 };
    },
  };
  const result = await purgeExpiredIdempotencyKeys(client, {
    maxAgeHours: 24,
    now: new Date('2026-12-01T12:00:00.000Z'),
  });
  assert.equal(result.deleted, 2);
  assert.equal(cutoff, '2026-11-30T12:00:00.000Z');
});
