import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApiClient, InvalidApiClientError, listApiClients } from '../src/api-clients.ts';
import { hashApiKey, parseApiKey } from '../src/api-keys.ts';

test('INT-02: createApiClient returns raw key once and stores hash', async () => {
  const stored: Array<Record<string, unknown>> = [];
  const db = {
    query: async (text: string, params?: unknown[]) => {
      if (text.includes('insert into integrations.api_clients')) {
        const row = {
          id: params?.[0],
          name: params?.[1],
          key_prefix: params?.[2],
          key_hash: params?.[3],
          scopes: params?.[4],
          default_group_id: params?.[5],
          active: true,
          last_used_at: null,
        };
        stored.push(row);
        return { rows: [row] };
      }
      if (text.includes('from integrations.api_clients')) {
        return { rows: stored };
      }
      throw new Error(`unexpected sql: ${text}`);
    },
  };

  const created = await createApiClient(db, {
    name: 'Portal',
    scopes: ['tickets:read', 'tickets:write'],
    default_group_id: 'grp_1',
  });
  assert.match(created.api_key, /^tk_live_[a-z0-9]+_/);
  const parsed = parseApiKey(created.api_key);
  assert.ok(parsed);
  assert.equal(parsed.prefix, created.key_prefix);
  assert.equal(stored[0]?.key_hash, hashApiKey(created.api_key));
  assert.ok(!JSON.stringify(stored).includes(created.api_key));

  const listed = await listApiClients(db);
  assert.equal(listed.data.length, 1);
  assert.equal(listed.data[0]?.name, 'Portal');
  assert.equal((listed.data[0] as { api_key?: string }).api_key, undefined);
});

test('INT-02: createApiClient rejects unknown scopes', async () => {
  const db = { query: async () => ({ rows: [] }) };
  await assert.rejects(
    () => createApiClient(db, { name: 'X', scopes: ['nope'] }),
    (err: unknown) => err instanceof InvalidApiClientError,
  );
});
