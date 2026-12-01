import assert from 'node:assert/strict';
import { test } from 'node:test';
import pg from 'pg';
import { createId } from '@lots/common';
import { runScheduledJobsOnce } from '../src/jobs.ts';

const databaseUrl = process.env.DATABASE_URL;

test('TCK-08/F6-05: scheduled jobs auto-close resolved tickets and purge idempotency keys', {
  skip: !databaseUrl,
}, async () => {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const db = { query: (text: string, params?: unknown[]) => pool.query(text, params) };
  const runId = `${Date.now()}`;
  const groupId = `grp_f605${runId.padStart(20, '0').slice(-20)}`;
  const customerId = createId('cus');
  const ticketId = createId('tkt');
  const clientId = `cli_f605${runId.padStart(20, '0').slice(-20)}`;
  const now = new Date('2026-12-01T12:00:00.000Z');

  try {
    await pool.query(
      `insert into identity.groups (id, name) values ($1, 'F6-05')
       on conflict (id) do nothing`,
      [groupId],
    );
    await pool.query(
      `insert into customers.customers (id, external_ref, name)
       values ($1, $2, 'F6-05 Kund')`,
      [customerId, `cust-f605-${runId}`],
    );
    await pool.query(
      `insert into tickets.tickets
         (id, subject, description, status, priority, group_id, customer_id, source,
          resolved_at, created_at, updated_at)
       values ($1, 'Auto-close me', '', 'resolved', 'normal', $2, $3, 'ui',
               $4::timestamptz, $4::timestamptz, $4::timestamptz)`,
      [ticketId, groupId, customerId, '2026-11-20T12:00:00.000Z'],
    );
    await pool.query(
      `insert into tickets.idempotency_keys (scope, key, request_hash, status_code, response, created_at)
       values ('agent:test', $1, 'hash', 200, '{}'::jsonb, $2::timestamptz)`,
      [`old-${runId}`, '2026-11-29T00:00:00.000Z'],
    );
    await pool.query(
      `insert into integrations.api_clients (id, name, key_prefix, key_hash, scopes)
       values ($1, 'F6-05', $2, $3, $4)`,
      [clientId, `f605${runId.slice(-4)}`, 'a'.repeat(64), ['tickets:read']],
    );
    await pool.query(
      `insert into integrations.idempotency_keys
         (api_client_id, key, request_hash, response, created_at)
       values ($1, $2, 'hash', '{"status_code":200,"body":null}'::jsonb, $3::timestamptz)`,
      [clientId, `old-${runId}`, '2026-11-29T00:00:00.000Z'],
    );

    const result = await runScheduledJobsOnce(db, {
      resolvedDays: 7,
      idempotencyMaxAgeHours: 24,
      now,
    });
    assert.ok(result.auto_closed >= 1);
    assert.ok(result.purged_ticket_keys >= 1);
    assert.ok(result.purged_integration_keys >= 1);

    const ticket = await pool.query(
      `select status, closed_at from tickets.tickets where id = $1`,
      [ticketId],
    );
    assert.equal(ticket.rows[0]?.status, 'closed');
    assert.ok(ticket.rows[0]?.closed_at);

    const event = await pool.query(
      `select type, actor_type, data from tickets.ticket_events
        where ticket_id = $1 and type = 'ticket.closed'
        order by created_at desc limit 1`,
      [ticketId],
    );
    assert.equal(event.rows[0]?.actor_type, 'system');
    assert.equal((event.rows[0]?.data as { reason?: string })?.reason, 'auto_close_resolved');

    const outbox = await pool.query(
      `select type from tickets.outbox where subject = $1 and type = 'ticket.closed'`,
      [ticketId],
    );
    assert.ok(outbox.rows.length >= 1);

    const stillTicketKey = await pool.query(
      `select 1 from tickets.idempotency_keys where key = $1`,
      [`old-${runId}`],
    );
    assert.equal(stillTicketKey.rows.length, 0);
    const stillIntKey = await pool.query(
      `select 1 from integrations.idempotency_keys where key = $1`,
      [`old-${runId}`],
    );
    assert.equal(stillIntKey.rows.length, 0);
  } finally {
    await pool.query(`delete from tickets.outbox where subject = $1`, [ticketId]);
    await pool.query(`delete from tickets.ticket_events where ticket_id = $1`, [ticketId]);
    await pool.query(`delete from tickets.tickets where id = $1`, [ticketId]);
    await pool.query(`delete from tickets.idempotency_keys where key = $1`, [`old-${runId}`]);
    await pool.query(`delete from integrations.idempotency_keys where api_client_id = $1`, [
      clientId,
    ]);
    await pool.query(`delete from integrations.api_clients where id = $1`, [clientId]);
    await pool.query(`delete from customers.customers where id = $1`, [customerId]);
    await pool.end();
  }
});
