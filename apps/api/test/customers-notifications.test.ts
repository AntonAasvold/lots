import assert from 'node:assert/strict';
import { test } from 'node:test';
import pg from 'pg';
import { createId } from '@lots/common';
import { createApp } from '../src/app.ts';

const issuer = process.env.OIDC_ISSUER ?? 'http://127.0.0.1:8081/realms/lots';
const audience = process.env.OIDC_AUDIENCE ?? 'lots-api';
const databaseUrl = process.env.DATABASE_URL;
const cliId = process.env.OIDC_CLI_CLIENT_ID ?? 'lots-cli';
const cliSecret = process.env.OIDC_CLI_CLIENT_SECRET ?? 'lots-cli-secret';

async function fetchToken(username: string): Promise<string> {
  const res = await fetch(`${issuer}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'password',
      client_id: cliId,
      client_secret: cliSecret,
      username,
      password: username,
      scope: 'openid profile email',
    }),
  });
  const body = (await res.json()) as { access_token?: string };
  if (!body.access_token) throw new Error('token failed');
  return body.access_token;
}

test('F2-05/WRK-06: list customers, customer detail, notifications mark read', {
  skip: !databaseUrl,
}, async () => {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const app = createApp({
    ping: async () => undefined,
    oidc: {
      config: { issuer, audience },
      db: { query: (text, params) => pool.query(text, params) },
    },
  });

  const adminToken = await fetchToken('admin');
  const agent1Token = await fetchToken('agent1');
  const adminAuth = { Authorization: `Bearer ${adminToken}` };

  const meRes = await app.request('http://localhost/agent/v1/me', {
    headers: { Authorization: `Bearer ${agent1Token}` },
  });
  assert.equal(meRes.status, 200);
  const agent1 = (await meRes.json()) as { id: string };

  const customerId = createId('cus');
  const ticketId = createId('tkt');
  const notificationId = createId('ntf');

  await pool.query(
    `insert into customers.customers (id, api_client_id, external_ref, name, email, metadata)
     values ($1, null, $2, 'Cleo Kund', 'cleo@example.com', '{"seed":true}'::jsonb)`,
    [customerId, `ext-${customerId}`],
  );
  await pool.query(
    `insert into tickets.tickets (id, subject, description, customer_id, source, status, assignee_id, metadata)
     values ($1, 'Notisärende', '', $2, 'ui', 'open', $3, '{"seed":true}'::jsonb)`,
    [ticketId, customerId, agent1.id],
  );
  await pool.query(
    `insert into tickets.notifications (id, agent_id, ticket_id, type)
     values ($1, $2, $3, 'ticket.assigned')`,
    [notificationId, agent1.id, ticketId],
  );

  try {
    const listRes = await app.request('http://localhost/agent/v1/customers?q=Cleo', {
      headers: adminAuth,
    });
    assert.equal(listRes.status, 200);
    const list = (await listRes.json()) as { data: Array<{ id: string; name: string }> };
    assert.ok(list.data.some((c) => c.id === customerId));

    const detailRes = await app.request(`http://localhost/agent/v1/customers/${customerId}`, {
      headers: { Authorization: `Bearer ${agent1Token}` },
    });
    assert.equal(detailRes.status, 200);
    const detail = (await detailRes.json()) as {
      id: string;
      tickets: Array<{ id: string }>;
    };
    assert.equal(detail.id, customerId);
    assert.ok(detail.tickets.some((t) => t.id === ticketId));

    const missing = await app.request('http://localhost/agent/v1/customers/cus_missing', {
      headers: adminAuth,
    });
    assert.equal(missing.status, 404);

    const notifRes = await app.request('http://localhost/agent/v1/notifications?unread_only=true', {
      headers: { Authorization: `Bearer ${agent1Token}` },
    });
    assert.equal(notifRes.status, 200);
    const notifs = (await notifRes.json()) as { data: Array<{ id: string; read_at: string | null }> };
    assert.ok(notifs.data.some((n) => n.id === notificationId && n.read_at === null));

    const patchRes = await app.request('http://localhost/agent/v1/notifications', {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${agent1Token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ids: [notificationId] }),
    });
    assert.equal(patchRes.status, 200);
    const patched = (await patchRes.json()) as { updated: number };
    assert.equal(patched.updated, 1);

    const after = await app.request('http://localhost/agent/v1/notifications?unread_only=true', {
      headers: { Authorization: `Bearer ${agent1Token}` },
    });
    const afterBody = (await after.json()) as { data: Array<{ id: string }> };
    assert.ok(!afterBody.data.some((n) => n.id === notificationId));

    const emptyPatch = await app.request('http://localhost/agent/v1/notifications', {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${agent1Token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    assert.equal(emptyPatch.status, 400);
  } finally {
    await pool.query(`delete from tickets.notifications where id = $1`, [notificationId]);
    await pool.query(`delete from tickets.tickets where id = $1`, [ticketId]);
    await pool.query(`delete from customers.customers where id = $1`, [customerId]);
    await pool.end();
  }
});
