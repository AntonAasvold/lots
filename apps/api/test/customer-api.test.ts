import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import { createId } from '@lots/common';
import { MemoryObjectStore } from '@lots/storage';
import { createApp } from '../src/app.ts';

const databaseUrl = process.env.DATABASE_URL;
const rawKey = 'tk_live_f502_lotsdemo-secret-value';
const keyHash = createHash('sha256').update(rawKey, 'utf8').digest('hex');
const clientId = 'cli_f502test00000000000000000001';
const otherClientId = 'cli_f502other000000000000000001';
const groupId = 'grp_f502support000000000000000001';
const agentId = 'agt_f502agent00000000000000000001';

test('F5-02/MSG-02/MSG-06: customer API uses views, hides internals, notifies on reply', {
  skip: !databaseUrl,
}, async () => {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const sql = { query: (text: string, params?: unknown[]) => pool.query(text, params) };
  const store = new MemoryObjectStore();
  const app = createApp({
    ping: async () => undefined,
    integrations: { db: sql },
    storage: store,
  });
  const auth = { Authorization: `Bearer ${rawKey}` };
  const runId = `${Date.now()}`;
  const customerRef = `cust-f502-${runId}`;
  const foreignTicketId = `tkt_f502o${runId.padStart(20, '0').slice(-20)}`;
  const createdTicketIds: string[] = [];

  try {
    await pool.query(
      `insert into identity.groups (id, name) values ($1, 'F5-02 Support')
       on conflict (id) do nothing`,
      [groupId],
    );
    await pool.query(
      `insert into identity.agents (id, issuer, subject, display_name, email, role, active)
       values ($1, 'https://example.com/f502', 'f502-agent', 'F5 Agent', 'f502-agent@example.com', 'agent', true)
       on conflict (id) do nothing`,
      [agentId],
    );
    await pool.query(`delete from integrations.idempotency_keys where api_client_id = any($1::text[])`, [
      [clientId, otherClientId],
    ]);
    const oldTickets = await pool.query(
      `select id from tickets.tickets where api_client_id = any($1::text[])`,
      [[clientId, otherClientId]],
    );
    for (const row of oldTickets.rows) {
      const id = String(row.id);
      await pool.query(`delete from tickets.notifications where ticket_id = $1`, [id]);
      await pool.query(`delete from tickets.attachments where ticket_id = $1`, [id]);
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
         ($1, 'F5-02 Portal', 'f502', $2, $3, $4),
         ($5, 'Other Portal', 'f502o', 'deadbeef', $6, $4)`,
      [
        clientId,
        keyHash,
        ['customer'],
        groupId,
        otherClientId,
        ['customer', 'tickets:read'],
      ],
    );

    const putRes = await app.request(`http://localhost/customer/v1/customers/${customerRef}`, {
      method: 'PUT',
      headers: {
        ...auth,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'f502-put-1',
      },
      body: JSON.stringify({
        name: 'Portal Kund',
        email: 'portal.kund@example.com',
      }),
    });
    assert.equal(putRes.status, 200);
    const profile = (await putRes.json()) as { id: string; name: string; external_ref: string };
    assert.equal(profile.external_ref, customerRef);
    assert.equal(profile.name, 'Portal Kund');

    const createRes = await app.request(
      `http://localhost/customer/v1/customers/${customerRef}/tickets`,
      {
        method: 'POST',
        headers: {
          ...auth,
          'Content-Type': 'application/json',
          'Idempotency-Key': 'f502-create-1',
        },
        body: JSON.stringify({
          subject: 'Portalärende',
          description: 'Skapat via kund-API',
          category: 'billing',
        }),
      },
    );
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      id: string;
      status: string;
      messages: unknown[];
      attachments: unknown[];
    };
    createdTicketIds.push(created.id);
    assert.equal(created.status, 'received');
    assert.equal(created.messages.length, 0);

    // Insert an internal note directly; must never appear in customer detail (MSG-02).
    const internalMsgId = createId('msg');
    const publicMsgId = createId('msg');
    await pool.query(
      `insert into tickets.messages
         (id, ticket_id, body, internal, author_type, author_id, author_display_name)
       values
         ($1, $3, 'Hemligt', true, 'agent', $4, 'F5 Agent'),
         ($2, $3, 'Publikt', false, 'agent', $4, 'F5 Agent')`,
      [internalMsgId, publicMsgId, created.id, agentId],
    );

    const detailRes = await app.request(
      `http://localhost/customer/v1/customers/${customerRef}/tickets/${created.id}`,
      { headers: auth },
    );
    assert.equal(detailRes.status, 200);
    const detail = (await detailRes.json()) as {
      status: string;
      messages: Array<{ body: string; author_display_name: string | null }>;
      assignee_id?: unknown;
      group_id?: unknown;
    };
    assert.equal(detail.status, 'received');
    assert.equal(detail.assignee_id, undefined);
    assert.equal(detail.group_id, undefined);
    assert.deepEqual(
      detail.messages.map((m) => m.body),
      ['Publikt'],
    );
    assert.equal(detail.messages[0]?.author_display_name, 'F5 Agent');

    // Foreign client's ticket → 404 (NFR-02).
    await pool.query(
      `insert into customers.customers (id, api_client_id, external_ref, name)
       values ('cus_f502other000000000000000001', $1, 'other-ref', 'Other')
       on conflict (id) do nothing`,
      [otherClientId],
    );
    await pool.query(
      `insert into tickets.tickets
         (id, subject, description, status, priority, group_id, customer_id, source, api_client_id)
       values ($1, 'Other', '', 'open', 'normal', $2, 'cus_f502other000000000000000001', 'api', $3)`,
      [foreignTicketId, groupId, otherClientId],
    );
    const foreign = await app.request(
      `http://localhost/customer/v1/customers/${customerRef}/tickets/${foreignTicketId}`,
      { headers: auth },
    );
    assert.equal(foreign.status, 404);

    // MSG-06: set pending_customer + assignee, customer reply → open + notification.
    await pool.query(
      `update tickets.tickets
          set status = 'pending_customer', assignee_id = $2, updated_at = now()
        where id = $1`,
      [created.id, agentId],
    );
    await pool.query(`delete from tickets.notifications where agent_id = $1`, [agentId]);

    const msgRes = await app.request(
      `http://localhost/customer/v1/customers/${customerRef}/tickets/${created.id}/messages`,
      {
        method: 'POST',
        headers: {
          ...auth,
          'Content-Type': 'application/json',
          'Idempotency-Key': 'f502-msg-1',
        },
        body: JSON.stringify({ body: 'Här är mer info' }),
      },
    );
    assert.equal(msgRes.status, 201);
    const msg = (await msgRes.json()) as { body: string; author_type: string };
    assert.equal(msg.body, 'Här är mer info');
    assert.equal(msg.author_type, 'customer');

    const after = await pool.query(`select status from tickets.tickets where id = $1`, [created.id]);
    assert.equal(after.rows[0]?.status, 'open');

    const notis = await pool.query(
      `select type from tickets.notifications where agent_id = $1 and ticket_id = $2`,
      [agentId, created.id],
    );
    assert.equal(notis.rows.length, 1);
    assert.equal(notis.rows[0]?.type, 'customer.reply');

    const listRes = await app.request(
      `http://localhost/customer/v1/customers/${customerRef}/tickets?status=in_progress`,
      { headers: auth },
    );
    assert.equal(listRes.status, 200);
    const list = (await listRes.json()) as { data: Array<{ id: string; status: string }> };
    assert.ok(list.data.some((t) => t.id === created.id && t.status === 'in_progress'));

    // TCK-09: reply on closed → 409.
    await pool.query(`update tickets.tickets set status = 'closed', closed_at = now() where id = $1`, [
      created.id,
    ]);
    const closedMsg = await app.request(
      `http://localhost/customer/v1/customers/${customerRef}/tickets/${created.id}/messages`,
      {
        method: 'POST',
        headers: {
          ...auth,
          'Content-Type': 'application/json',
          'Idempotency-Key': 'f502-msg-closed',
        },
        body: JSON.stringify({ body: 'för sent' }),
      },
    );
    assert.equal(closedMsg.status, 409);

    // Close a fresh ticket from customer side.
    const create2 = await app.request(
      `http://localhost/customer/v1/customers/${customerRef}/tickets`,
      {
        method: 'POST',
        headers: {
          ...auth,
          'Content-Type': 'application/json',
          'Idempotency-Key': 'f502-create-2',
        },
        body: JSON.stringify({ subject: 'Att stänga' }),
      },
    );
    assert.equal(create2.status, 201);
    const ticket2 = (await create2.json()) as { id: string };
    createdTicketIds.push(ticket2.id);

    const closeRes = await app.request(
      `http://localhost/customer/v1/customers/${customerRef}/tickets/${ticket2.id}/close`,
      {
        method: 'POST',
        headers: {
          ...auth,
          'Idempotency-Key': 'f502-close-1',
        },
      },
    );
    assert.equal(closeRes.status, 200);
    const closed = (await closeRes.json()) as { status: string };
    assert.equal(closed.status, 'closed');

    const missingScope = await app.request(
      `http://localhost/customer/v1/customers/${customerRef}/tickets`,
      {
        headers: { Authorization: 'Bearer tk_live_f502_wrong-secret-value' },
      },
    );
    assert.equal(missingScope.status, 401);
  } finally {
    for (const id of [...createdTicketIds, foreignTicketId]) {
      await pool.query(`delete from tickets.notifications where ticket_id = $1`, [id]);
      await pool.query(`delete from tickets.attachments where ticket_id = $1`, [id]);
      await pool.query(`delete from tickets.ticket_events where ticket_id = $1`, [id]);
      await pool.query(`delete from tickets.messages where ticket_id = $1`, [id]);
      await pool.query(`delete from tickets.outbox where subject = $1`, [id]);
      await pool.query(`delete from tickets.tickets where id = $1`, [id]);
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
    await pool.end();
  }
});
