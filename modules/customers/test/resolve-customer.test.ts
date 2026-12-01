import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createId } from '@lots/common';
import { resolveCustomer } from '../src/index.ts';

test('TCK-04: resolveCustomer creates a new customer when id is omitted', async () => {
  const rows: Array<Record<string, unknown>> = [];
  const client = {
    async query(text: string, params: unknown[] = []) {
      if (text.includes('insert into customers.customers')) {
        const row = {
          id: params[0],
          name: params[3],
          email: params[4],
          phone: params[5],
          external_ref: params[2],
        };
        rows.push(row);
        return { rows: [row] };
      }
      return { rows: [] };
    },
  };

  const customer = await resolveCustomer(client, {
    name: 'Nova Nord',
    email: 'nova@example.com',
  });
  assert.ok(customer.id.startsWith('cus_'));
  assert.equal(customer.name, 'Nova Nord');
  assert.equal(customer.email, 'nova@example.com');
  assert.equal(customer.external_ref, `ui:${customer.id}`);
  assert.equal(rows.length, 1);
});

test('TCK-04: resolveCustomer fails when given id is missing', async () => {
  const missingId = createId('cus');
  const client = {
    async query() {
      return { rows: [] };
    },
  };
  await assert.rejects(
    () => resolveCustomer(client, { id: missingId, name: 'Saknad' }),
    (err: Error & { code?: string }) => err.code === 'customer_not_found',
  );
});
