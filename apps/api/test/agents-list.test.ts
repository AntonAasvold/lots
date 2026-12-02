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

test('TCK-05: agent lists group members; missing group_id is 422', {
  skip: !databaseUrl,
}, async () => {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const sql = { query: (text: string, params?: unknown[]) => pool.query(text, params) };
  const app = createApp({
    ping: async () => undefined,
    oidc: { config: { issuer, audience }, db: sql },
  });

  try {
    const token = await fetchToken('agent1');
    const auth = { Authorization: `Bearer ${token}` };

    const missing = await app.request('http://localhost/agent/v1/agents', { headers: auth });
    assert.equal(missing.status, 422);

    const me = await app.request('http://localhost/agent/v1/me', { headers: auth });
    assert.equal(me.status, 200);
    const profile = (await me.json()) as { groups: Array<{ id: string }> };
    const groupId = profile.groups[0]?.id;
    assert.ok(groupId);

    const ok = await app.request(
      `http://localhost/agent/v1/agents?group_id=${encodeURIComponent(groupId)}`,
      { headers: auth },
    );
    assert.equal(ok.status, 200);
    const page = (await ok.json()) as { data: Array<{ id: string; display_name: string }> };
    assert.ok(page.data.length >= 1);
    assert.ok(page.data.every((a) => a.id.startsWith('agt_')));

    const adminToken = await fetchToken('admin');
    const all = await app.request('http://localhost/agent/v1/agents', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(all.status, 200);
  } finally {
    await pool.end();
  }
});
