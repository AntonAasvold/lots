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

test('F2-03: list and get ticket by number for authenticated agent', { skip: !databaseUrl }, async () => {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const app = createApp({
    ping: async () => undefined,
    oidc: {
      config: { issuer, audience },
      db: { query: (text, params) => pool.query(text, params) },
    },
  });

  const token = await fetchToken('admin');
  const meRes = await app.request('http://localhost/agent/v1/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(meRes.status, 200);
  const me = (await meRes.json()) as { id: string; role: string };
  assert.equal(me.role, 'admin');

  const ticketId = createId('tkt');
  const customerId = createId('cus');
  await pool.query(
    `insert into customers.customers (id, api_client_id, external_ref, name, email, metadata)
     values ($1, null, $2, 'Test Kund', 'testkund@example.com', '{"seed":true}'::jsonb)`,
    [customerId, `ext-${customerId}`],
  );
  const inserted = await pool.query<{ number: string }>(
    `insert into tickets.tickets (id, subject, description, customer_id, source, status, assignee_id, metadata)
     values ($1, 'API-lästest', 'beskrivning', $2, 'ui', 'open', $3, '{"seed":true}'::jsonb)
     returning number::text`,
    [ticketId, customerId, me.id],
  );
  const number = Number(inserted.rows[0]?.number);

  try {
    const listRes = await app.request('http://localhost/agent/v1/tickets?q=API-lästest', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(listRes.status, 200);
    const list = (await listRes.json()) as { data: Array<{ number: number; subject: string }> };
    assert.ok(list.data.some((t) => t.number === number));

    const getRes = await app.request(`http://localhost/agent/v1/tickets/${number}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(getRes.status, 200);
    const detail = (await getRes.json()) as { number: number; customer_name: string };
    assert.equal(detail.number, number);
    assert.equal(detail.customer_name, 'Test Kund');

    const missing = await app.request('http://localhost/agent/v1/tickets/99999999', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(missing.status, 404);
  } finally {
    await pool.query(`delete from tickets.tickets where id = $1`, [ticketId]);
    await pool.query(`delete from customers.customers where id = $1`, [customerId]);
    await pool.end();
  }
});
