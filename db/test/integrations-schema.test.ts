/**
 * F1-03: integrations tables for API clients, webhooks and idempotency.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { createId } from '../../modules/common/src/index.ts';

const adminUrl = process.env.TEST_DATABASE_URL;
if (!adminUrl) throw new Error('TEST_DATABASE_URL is missing.');

const admin = new pg.Client({ connectionString: adminUrl });

before(() => admin.connect());
after(() => admin.end());

test('F1-03: integrations_service can create a client, endpoint and delivery', async () => {
  const url = adminUrl.replace(
    'postgres://lots:lots@',
    'postgres://integrations_service:integrations_service@',
  );
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  try {
    await db.query('begin');
    const clientId = createId('cli');
    const endpointId = createId('whk');
    const deliveryId = createId('whd');
    await db.query(
      `insert into integrations.api_clients (id, name, key_prefix, key_hash, scopes)
       values ($1, 'Portal', 'abcd', 'hash', array['tickets:write','customer'])`,
      [clientId],
    );
    await db.query(
      `insert into integrations.webhook_endpoints (id, api_client_id, url, secret, event_types)
       values ($1, $2, 'https://example.com/hooks', 'secret', array['ticket.created'])`,
      [endpointId, clientId],
    );
    await db.query(
      `insert into integrations.webhook_deliveries (id, endpoint_id, event_id, status, attempts, payload)
       values ($1, $2, 'evt_1', 'pending', 0, '{"specversion":"1.0"}'::jsonb)`,
      [deliveryId, endpointId],
    );
    const { rows } = await db.query(
      `select status from integrations.webhook_deliveries where id = $1`,
      [deliveryId],
    );
    assert.equal(rows[0]?.status, 'pending');
    await db.query('rollback');
  } finally {
    await db.end();
  }
});

test('F1-03: idempotency keys are unique per client', async () => {
  await admin.query('begin');
  try {
    const clientId = createId('cli');
    await admin.query(
      `insert into integrations.api_clients (id, name, key_prefix, key_hash, scopes)
       values ($1, 'A', 'p1', 'h', '{}')`,
      [clientId],
    );
    await admin.query(
      `insert into integrations.idempotency_keys (api_client_id, key, request_hash, response)
       values ($1, 'k1', 'rh', '{"ok":true}'::jsonb)`,
      [clientId],
    );
    await admin.query('savepoint s');
    await assert.rejects(
      () =>
        admin.query(
          `insert into integrations.idempotency_keys (api_client_id, key, request_hash, response)
           values ($1, 'k1', 'other', '{}'::jsonb)`,
          [clientId],
        ),
      (err: { code?: string }) => err.code === '23505',
    );
    await admin.query('rollback to savepoint s');
  } finally {
    await admin.query('rollback');
  }
});
