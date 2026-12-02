import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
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

test('INT-03/INT-04: admin can manage webhooks and list deliveries; agent gets 403', {
  skip: !databaseUrl,
}, async () => {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const sql = { query: (text: string, params?: unknown[]) => pool.query(text, params) };
  const app = createApp({
    ping: async () => undefined,
    oidc: {
      config: { issuer, audience },
      db: sql,
    },
    integrations: { db: sql },
  });

  const clientId = createId('cli');
  const keyHash = createHash('sha256').update(`f604-${Date.now()}`, 'utf8').digest('hex');
  const prefix = `f64${randomBytes(2).toString('hex')}`;
  let endpointId: string | undefined;

  try {
    await pool.query(
      `insert into integrations.api_clients (id, name, key_prefix, key_hash, scopes)
       values ($1, 'F6-04 Portal', $2, $3, $4)`,
      [clientId, prefix, keyHash, ['tickets:read']],
    );

    const agentToken = await fetchToken('agent1');
    const denied = await app.request('http://localhost/agent/v1/admin/webhooks', {
      headers: { Authorization: `Bearer ${agentToken}` },
    });
    assert.equal(denied.status, 403);

    const adminToken = await fetchToken('admin');
    const auth = { Authorization: `Bearer ${adminToken}` };
    const secret = `whsec_${randomBytes(12).toString('hex')}`;
    const createdRes = await app.request('http://localhost/agent/v1/admin/webhooks', {
      method: 'POST',
      headers: {
        ...auth,
        'Content-Type': 'application/json',
        'Idempotency-Key': `f604-${Date.now()}`,
      },
      body: JSON.stringify({
        api_client_id: clientId,
        url: 'https://example.com/lots-hooks',
        event_types: ['ticket.created.v1', 'message.created.v1'],
        secret,
      }),
    });
    assert.equal(createdRes.status, 201);
    const created = (await createdRes.json()) as {
      id: string;
      url: string;
      secret?: string;
      active: boolean;
    };
    endpointId = created.id;
    assert.ok(created.id.startsWith('whk_'));
    assert.equal(created.url, 'https://example.com/lots-hooks');
    assert.equal(created.secret, undefined);
    assert.equal(created.active, true);

    const listRes = await app.request(
      `http://localhost/agent/v1/admin/webhooks?api_client_id=${clientId}`,
      { headers: auth },
    );
    assert.equal(listRes.status, 200);
    const list = (await listRes.json()) as { data: Array<{ id: string }> };
    assert.ok(list.data.some((w) => w.id === created.id));

    const patchedRes = await app.request(
      `http://localhost/agent/v1/admin/webhooks/${created.id}`,
      {
        method: 'PATCH',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: false }),
      },
    );
    assert.equal(patchedRes.status, 200);
    assert.equal(((await patchedRes.json()) as { active: boolean }).active, false);

    await pool.query(
      `insert into integrations.webhook_deliveries
         (id, endpoint_id, event_id, status, attempts, next_attempt_at, payload, last_response_code, last_error)
       values ($1, $2, $3, 'failed', 2, null, '{}'::jsonb, 500, 'HTTP 500')`,
      [createId('whd'), created.id, createId('evt')],
    );

    const deliveriesRes = await app.request(
      `http://localhost/agent/v1/admin/webhooks/${created.id}/deliveries`,
      { headers: auth },
    );
    assert.equal(deliveriesRes.status, 200);
    const deliveries = (await deliveriesRes.json()) as {
      data: Array<{ status: string; last_error: string | null; payload?: unknown }>;
    };
    assert.equal(deliveries.data.length, 1);
    assert.equal(deliveries.data[0]?.status, 'failed');
    assert.equal(deliveries.data[0]?.last_error, 'HTTP 500');
    assert.equal(deliveries.data[0]?.payload, undefined);
  } finally {
    if (endpointId) {
      await pool.query(`delete from integrations.webhook_deliveries where endpoint_id = $1`, [
        endpointId,
      ]);
      await pool.query(`delete from integrations.webhook_endpoints where id = $1`, [endpointId]);
    }
    await pool.query(`delete from integrations.api_clients where id = $1`, [clientId]);
    await pool.end();
  }
});
