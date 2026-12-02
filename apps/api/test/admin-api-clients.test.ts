import assert from 'node:assert/strict';
import { test } from 'node:test';
import pg from 'pg';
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

test('INT-02: admin can create API client and key is shown once; agent gets 403', {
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
  });

  let createdId: string | undefined;
  try {
    const agentToken = await fetchToken('agent1');
    const denied = await app.request('http://localhost/agent/v1/admin/api-clients', {
      headers: { Authorization: `Bearer ${agentToken}` },
    });
    assert.equal(denied.status, 403);

    const adminToken = await fetchToken('admin');
    const auth = { Authorization: `Bearer ${adminToken}` };
    const createRes = await app.request('http://localhost/agent/v1/admin/api-clients', {
      method: 'POST',
      headers: {
        ...auth,
        'Content-Type': 'application/json',
        'Idempotency-Key': `f406-${Date.now()}`,
      },
      body: JSON.stringify({
        name: 'F4-06 Testportal',
        scopes: ['tickets:read', 'tickets:write'],
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      id: string;
      name: string;
      key_prefix: string;
      api_key: string;
      scopes: string[];
    };
    createdId = created.id;
    assert.equal(created.name, 'F4-06 Testportal');
    assert.match(created.api_key, /^tk_live_/);
    assert.ok(created.scopes.includes('tickets:read'));

    const listed = await app.request('http://localhost/agent/v1/admin/api-clients', {
      headers: auth,
    });
    assert.equal(listed.status, 200);
    const page = (await listed.json()) as { data: Array<{ id: string; api_key?: string }> };
    const row = page.data.find((c) => c.id === created.id);
    assert.ok(row);
    assert.equal(row.api_key, undefined);
  } finally {
    if (createdId) {
      await pool.query(`delete from integrations.api_clients where id = $1`, [createdId]);
    }
    await pool.end();
  }
});
