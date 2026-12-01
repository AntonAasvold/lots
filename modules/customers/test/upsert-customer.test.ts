import assert from 'node:assert/strict';
import { test } from 'node:test';
import { upsertCustomerForClient } from '../src/repository.ts';

test('AUT-01: upsertCustomerForClient inserts then updates on conflict', async () => {
  const rows = new Map<string, Record<string, unknown>>();
  const db = {
    query: async (text: string, params?: unknown[]) => {
      if (!text.includes('insert into customers.customers')) {
        throw new Error(`unexpected sql: ${text}`);
      }
      const apiClientId = String(params?.[1]);
      const externalRef = String(params?.[2]);
      const key = `${apiClientId}:${externalRef}`;
      const name = (params?.[3] as string | null) ?? null;
      const email = (params?.[4] as string | null) ?? null;
      const phone = (params?.[5] as string | null) ?? null;
      const existing = rows.get(key);
      if (!existing) {
        const row = {
          id: String(params?.[0]),
          name: name ?? externalRef,
          email,
          phone,
          external_ref: externalRef,
        };
        rows.set(key, row);
        return { rows: [row] };
      }
      const updated = {
        ...existing,
        name: name ?? existing.name,
        email: email ?? existing.email,
        phone: phone ?? existing.phone,
      };
      rows.set(key, updated);
      return { rows: [updated] };
    },
  };

  const first = await upsertCustomerForClient(db, {
    api_client_id: 'cli_1',
    external_ref: 'ext-1',
    name: 'Ada',
  });
  assert.equal(first.name, 'Ada');

  const second = await upsertCustomerForClient(db, {
    api_client_id: 'cli_1',
    external_ref: 'ext-1',
    email: 'ada@example.com',
  });
  assert.equal(second.name, 'Ada');
  assert.equal(second.email, 'ada@example.com');
  assert.equal(rows.size, 1);
});
