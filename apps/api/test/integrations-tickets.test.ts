import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import { createApp } from '../src/app.ts';

const databaseUrl = process.env.DATABASE_URL;
const rawKey = 'tk_live_f404_lotsdemo-secret-value';
const keyHash = createHash('sha256').update(rawKey, 'utf8').digest('hex');
const clientId = 'cli_f404test00000000000000000001';
const otherClientId = 'cli_f404other0000000000000000001';
const groupId = 'grp_f404support000000000000000001';

test('F4-04/AUT-01/INT-05/MSG-02: integrations tickets create, dedupe, filter, 404', {
  skip: !databaseUrl,
}, async () => {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const sql = { query: (text: string, params?: unknown[]) => pool.query(text, params) };
  const app = createApp({
    ping: async () => undefined,
    integrations: { db: sql },
  });
  const auth = { Authorization: `Bearer ${rawKey}` };
  const createdIds: string[] = [];
  const runId = `${Date.now()}`;
  const ticketExt = `ext-f404-${runId}`;
  const customerExt = `cust-f404-${runId}`;
  const otherTicketId = `tkt_f404o${runId.padStart(20, '0').slice(-20)}`;

  try {
    await pool.query(
      `insert into identity.groups (id, name) values ($1, 'F4-04 Support')
       on conflict (id) do nothing`,
      [groupId],
    );
    await pool.query(`delete from integrations.idempotency_keys where api_client_id = any($1::text[])`, [
      [clientId, otherClientId],
    ]);
    // Remove leftover tickets/customers from earlier runs for these clients.
    const oldTickets = await pool.query(
      `select id from tickets.tickets where api_client_id = any($1::text[])`,
      [[clientId, otherClientId]],
    );
    for (const row of oldTickets.rows) {
      const id = String(row.id);
      await pool.query(`delete from tickets.ticket_events where ticket_id = $1`, [id]);
      await pool.query(`delete from tickets.messages where ticket_id = $1`, [id]);
      await pool.query(`delete from tickets.outbox where subject = $1`, [id]);
      await pool.query(`delete from tickets.tickets where id = $1`, [id]);
    }
    await pool.query(`delete from customers.customers where api_client_id = any($1::text[])`, [
      [clientId, otherClientId],
    ]);
    await pool.query(`delete from integrations.api_clients where id = any($1::text[])`, [
      [clientId, otherClientId],
    ]);
    await pool.query(
      `insert into integrations.api_clients
         (id, name, key_prefix, key_hash, scopes, default_group_id)
       values
         ($1, 'F4-04 Portal', 'f404', $2, $3, $4),
         ($5, 'Other Portal', 'f404o', 'deadbeef', $6, $4)`,
      [
        clientId,
        keyHash,
        ['tickets:read', 'tickets:write'],
        groupId,
        otherClientId,
        ['tickets:read', 'tickets:write', 'tickets:internal'],
      ],
    );

    const createBody = {
      subject: 'Integrationsärende',
      description: 'Skapat via API',
      external_ref: ticketExt,
      customer: {
        external_ref: customerExt,
        name: 'Kalle Kund',
        email: 'kalle@example.com',
      },
      tags: ['api'],
      metadata: { channel: 'portal' },
    };

    const createdRes = await app.request('http://localhost/api/v1/tickets', {
      method: 'POST',
      headers: {
        ...auth,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'f404-create-1',
      },
      body: JSON.stringify(createBody),
    });
    assert.equal(createdRes.status, 201);
    const created = (await createdRes.json()) as {
      id: string;
      external_ref: string;
      customer_external_ref: string;
      messages: unknown[];
    };
    createdIds.push(created.id);
    assert.equal(created.external_ref, ticketExt);
    assert.equal(created.customer_external_ref, customerExt);

    const replay = await app.request('http://localhost/api/v1/tickets', {
      method: 'POST',
      headers: {
        ...auth,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'f404-create-1',
      },
      body: JSON.stringify(createBody),
    });
    assert.equal(replay.status, 201);
    assert.equal(((await replay.json()) as { id: string }).id, created.id);

    const dedupe = await app.request('http://localhost/api/v1/tickets', {
      method: 'POST',
      headers: {
        ...auth,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'f404-create-2',
      },
      body: JSON.stringify(createBody),
    });
    assert.equal(dedupe.status, 200);
    assert.equal(((await dedupe.json()) as { id: string }).id, created.id);

    const listed = await app.request(
      `http://localhost/api/v1/tickets?external_ref=${encodeURIComponent(ticketExt)}`,
      { headers: auth },
    );
    assert.equal(listed.status, 200);
    const listBody = (await listed.json()) as { data: Array<{ id: string }> };
    assert.equal(listBody.data.length, 1);
    assert.equal(listBody.data[0]?.id, created.id);

    const got = await app.request(`http://localhost/api/v1/tickets/${created.id}`, {
      headers: auth,
    });
    assert.equal(got.status, 200);

    // Seed an internal message directly, then assert MSG-02 filtering.
    await pool.query(
      `insert into tickets.messages
         (id, ticket_id, body, internal, author_type, author_id, author_display_name)
       values ('msg_f404internal00000000000000001', $1, 'Hemligt', true, 'agent', null, 'Agent')`,
      [created.id],
    );
    await pool.query(
      `insert into tickets.messages
         (id, ticket_id, body, internal, author_type, author_id, author_display_name)
       values ('msg_f404public000000000000000001', $1, 'Synligt', false, 'customer', null, 'Kund')`,
      [created.id],
    );
    const detail = (await (
      await app.request(`http://localhost/api/v1/tickets/${created.id}`, { headers: auth })
    ).json()) as { messages: Array<{ body: string; internal: boolean }> };
    assert.equal(detail.messages.length, 1);
    assert.equal(detail.messages[0]?.body, 'Synligt');
    assert.equal(detail.messages[0]?.internal, false);

    const internalDenied = await app.request(`http://localhost/api/v1/tickets/${created.id}/messages`, {
      method: 'POST',
      headers: {
        ...auth,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'f404-msg-internal',
      },
      body: JSON.stringify({ body: 'Intern notis', internal: true }),
    });
    assert.equal(internalDenied.status, 403);

    const publicMsg = await app.request(`http://localhost/api/v1/tickets/${created.id}/messages`, {
      method: 'POST',
      headers: {
        ...auth,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'f404-msg-public',
      },
      body: JSON.stringify({ body: 'Uppföljning från portal' }),
    });
    assert.equal(publicMsg.status, 201);

    const patched = await app.request(`http://localhost/api/v1/tickets/${created.id}`, {
      method: 'PATCH',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ priority: 'high', metadata: { channel: 'api' } }),
    });
    assert.equal(patched.status, 200);
    const patchedBody = (await patched.json()) as {
      priority: string;
      metadata: { channel: string };
    };
    assert.equal(patchedBody.priority, 'high');
    assert.equal(patchedBody.metadata.channel, 'api');

    const events = await app.request(`http://localhost/api/v1/tickets/${created.id}/events`, {
      headers: auth,
    });
    assert.equal(events.status, 200);
    const eventBody = (await events.json()) as { data: Array<{ type: string; data: { internal?: boolean } }> };
    assert.ok(eventBody.data.length >= 1);
    assert.ok(
      !eventBody.data.some(
        (e) => e.type === 'message.created' && e.data && (e.data as { internal?: boolean }).internal === true,
      ),
    );

    // Other client's ticket is 404 (NFR-02).
    const otherCustomerId = `cus_f404o${runId.padStart(20, '0').slice(-20)}`;
    await pool.query(
      `insert into customers.customers (id, api_client_id, external_ref, name)
       values ($1, $2, $3, 'Annan')`,
      [otherCustomerId, otherClientId, `other-cust-${runId}`],
    );
    await pool.query(
      `insert into tickets.tickets
         (id, subject, description, status, priority, group_id, customer_id, source, api_client_id, external_ref)
       values ($1, 'Annat', '', 'new', 'normal', $2, $3, 'api', $4, $5)`,
      [otherTicketId, groupId, otherCustomerId, otherClientId, `other-ext-${runId}`],
    );
    createdIds.push(otherTicketId);
    const foreign = await app.request(`http://localhost/api/v1/tickets/${otherTicketId}`, {
      headers: auth,
    });
    assert.equal(foreign.status, 404);
  } finally {
    for (const id of createdIds) {
      await pool.query(`delete from tickets.ticket_events where ticket_id = $1`, [id]).catch(() => undefined);
      await pool.query(`delete from tickets.messages where ticket_id = $1`, [id]).catch(() => undefined);
      await pool.query(`delete from tickets.outbox where subject = $1`, [id]).catch(() => undefined);
      await pool.query(`delete from tickets.tickets where id = $1`, [id]).catch(() => undefined);
    }
    await pool.query(`delete from customers.customers where api_client_id = any($1::text[])`, [
      [clientId, otherClientId],
    ]);
    await pool.query(`delete from integrations.idempotency_keys where api_client_id = any($1::text[])`, [
      [clientId, otherClientId],
    ]);
    await pool.query(`delete from integrations.api_clients where id = any($1::text[])`, [
      [clientId, otherClientId],
    ]);
    await pool.query(`delete from identity.groups where id = $1`, [groupId]).catch(() => undefined);
    await pool.end();
  }
});
