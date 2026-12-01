import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import { createId } from '@lots/common';
import { relayOutboxOnce } from '../src/relay.ts';

const databaseUrl = process.env.DATABASE_URL;

test('F6-02: outbox relay creates webhook_deliveries and marks published', {
  skip: !databaseUrl,
}, async () => {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const db = { query: (text: string, params?: unknown[]) => pool.query(text, params) };
  const runId = `${Date.now()}`;
  const clientId = `cli_f602${runId.padStart(20, '0').slice(-20)}`;
  const groupId = `grp_f602${runId.padStart(20, '0').slice(-20)}`;
  const customerId = createId('cus');
  const ticketId = createId('tkt');
  const endpointId = createId('whk');
  const eventId = createId('evt');
  const keyHash = createHash('sha256').update(`key-${runId}`, 'utf8').digest('hex');

  try {
    await pool.query(
      `insert into identity.groups (id, name) values ($1, 'F6-02')
       on conflict (id) do nothing`,
      [groupId],
    );
    await pool.query(
      `insert into integrations.api_clients
         (id, name, key_prefix, key_hash, scopes, default_group_id)
       values ($1, 'Relay Portal', $2, $3, $4, $5)`,
      [clientId, `f602${runId.slice(-4)}`, keyHash, ['tickets:read', 'tickets:write'], groupId],
    );
    await pool.query(
      `insert into integrations.webhook_endpoints
         (id, api_client_id, url, secret, event_types, active)
       values ($1, $2, 'https://example.com/hooks', 'whsec_test', $3, true)`,
      [endpointId, clientId, ['ticket.created.v1']],
    );
    await pool.query(
      `insert into customers.customers (id, api_client_id, external_ref, name)
       values ($1, $2, $3, 'Relay Kund')`,
      [customerId, clientId, `cust-f602-${runId}`],
    );
    await pool.query(
      `insert into tickets.tickets
         (id, subject, description, status, priority, group_id, customer_id, source, api_client_id)
       values ($1, 'Relay ticket', '', 'new', 'normal', $2, $3, 'api', $4)`,
      [ticketId, groupId, customerId, clientId],
    );
    await pool.query(
      `insert into tickets.outbox (id, type, subject, data)
       values ($1, 'ticket.created', $2, $3::jsonb)`,
      [eventId, ticketId, JSON.stringify({ ticket_id: ticketId, status: 'new' })],
    );

    const result = await relayOutboxOnce(db, 20);
    assert.ok(result.processed >= 1);
    assert.ok(result.deliveries >= 1);

    const outbox = await pool.query(
      `select published_at from tickets.outbox where id = $1`,
      [eventId],
    );
    assert.ok(outbox.rows[0]?.published_at);

    const deliveries = await pool.query(
      `select status, payload from integrations.webhook_deliveries
        where endpoint_id = $1 and event_id = $2`,
      [endpointId, eventId],
    );
    assert.equal(deliveries.rows.length, 1);
    assert.equal(deliveries.rows[0]?.status, 'pending');
    const payload = deliveries.rows[0]?.payload as {
      type: string;
      data: { ticket: { id: string; customer_external_ref: string } };
    };
    assert.equal(payload.type, 'ticket.created.v1');
    assert.equal(payload.data.ticket.id, ticketId);
    assert.equal(payload.data.ticket.customer_external_ref, `cust-f602-${runId}`);

    // Second tick is a no-op for this event (already published).
    const again = await relayOutboxOnce(db, 20);
    assert.equal(
      (
        await pool.query(
          `select count(*)::int as n from integrations.webhook_deliveries where event_id = $1`,
          [eventId],
        )
      ).rows[0]?.n,
      1,
    );
    void again;
  } finally {
    await pool.query(`delete from integrations.webhook_deliveries where endpoint_id = $1`, [
      endpointId,
    ]);
    await pool.query(`delete from integrations.webhook_endpoints where id = $1`, [endpointId]);
    await pool.query(`delete from tickets.outbox where id = $1`, [eventId]);
    await pool.query(`delete from tickets.ticket_events where ticket_id = $1`, [ticketId]);
    await pool.query(`delete from tickets.tickets where id = $1`, [ticketId]);
    await pool.query(`delete from customers.customers where id = $1`, [customerId]);
    await pool.query(`delete from integrations.api_clients where id = $1`, [clientId]);
    await pool.end();
  }
});
