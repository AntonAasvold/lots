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

test('WRK-04: GET /stream emits ticket.changed for readable tickets', {
  skip: !databaseUrl,
}, async () => {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const app = createApp({
    ping: async () => undefined,
    oidc: {
      config: { issuer, audience },
      db: { query: (text, params) => pool.query(text, params) },
      createListenClient: async () => {
        const client = new pg.Client({ connectionString: databaseUrl });
        await client.connect();
        return client;
      },
    },
  });

  const token = await fetchToken('admin');
  const meRes = await app.request('http://localhost/agent/v1/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const me = (await meRes.json()) as { id: string };

  const customerId = createId('cus');
  const ticketId = createId('tkt');
  await pool.query(
    `insert into customers.customers (id, api_client_id, external_ref, name, metadata)
     values ($1, null, $2, 'SSE Kund', '{"seed":true}'::jsonb)`,
    [customerId, `ext-${customerId}`],
  );
  await pool.query(
    `insert into tickets.tickets (id, subject, description, customer_id, source, status, assignee_id, metadata)
     values ($1, 'SSE-ärende', '', $2, 'ui', 'open', $3, '{"seed":true}'::jsonb)`,
    [ticketId, customerId, me.id],
  );

  try {
    const streamRes = await app.request('http://localhost/agent/v1/stream', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(streamRes.status, 200);
    assert.ok(streamRes.body);

    const reader = streamRes.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let sawReady = false;
    let sawChanged = false;
    const deadline = Date.now() + 8000;

    while (Date.now() < deadline && !(sawReady && sawChanged)) {
      if (sawReady && !sawChanged) {
        await pool.query(`update tickets.tickets set subject = 'SSE-uppdaterad' where id = $1`, [
          ticketId,
        ]);
      }

      const remaining = Math.max(50, deadline - Date.now());
      const result = await Promise.race([
        reader.read(),
        new Promise<{ done: false; value: Uint8Array }>((resolve) =>
          setTimeout(() => resolve({ done: false, value: new Uint8Array() }), Math.min(remaining, 200)),
        ),
      ]);

      if (result.value && result.value.length > 0) {
        buffer += decoder.decode(result.value, { stream: true });
      }
      if (buffer.includes('event: ready')) sawReady = true;
      if (buffer.includes('event: ticket.changed') && buffer.includes(ticketId)) {
        sawChanged = true;
      }
      if (result.done) break;
    }

    await reader.cancel().catch(() => undefined);
    assert.equal(sawReady, true, `expected ready event, got: ${buffer}`);
    assert.equal(sawChanged, true, `expected ticket.changed, got: ${buffer}`);
  } finally {
    await pool.query(`delete from tickets.tickets where id = $1`, [ticketId]);
    await pool.query(`delete from customers.customers where id = $1`, [customerId]);
    await pool.end();
  }
});
