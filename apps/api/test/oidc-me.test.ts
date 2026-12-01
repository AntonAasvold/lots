import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { createApp } from '../src/app.ts';

const issuer = process.env.OIDC_ISSUER ?? 'http://127.0.0.1:8081/realms/lots';
const audience = process.env.OIDC_AUDIENCE ?? 'lots-api';
const databaseUrl = process.env.DATABASE_URL ?? process.env.TEST_DATABASE_URL;
const cliId = process.env.OIDC_CLI_CLIENT_ID ?? 'lots-cli';
const cliSecret = process.env.OIDC_CLI_CLIENT_SECRET ?? 'lots-cli-secret';

async function fetchToken(username: string, password = username): Promise<string> {
  const res = await fetch(`${issuer}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'password',
      client_id: cliId,
      client_secret: cliSecret,
      username,
      password,
      scope: 'openid profile email',
    }),
  });
  const body = (await res.json()) as { access_token?: string; error?: string };
  if (!res.ok || !body.access_token) {
    throw new Error(`token failed: ${res.status} ${JSON.stringify(body)}`);
  }
  return body.access_token;
}

const hasEnv = Boolean(databaseUrl);

test('F2-02: GET /agent/v1/me returns agent for a Keycloak token', { skip: !hasEnv }, async () => {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const app = createApp({
    ping: async () => undefined,
    oidc: {
      config: { issuer, audience },
      db: { query: (text, params) => pool.query(text, params) },
    },
  });

  try {
    const token = await fetchToken('agent1');
    const res = await app.request('http://localhost/agent/v1/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      email: string;
      role: string;
      display_name: string;
      id: string;
    };
    assert.equal(body.email, 'agent1@example.com');
    assert.equal(body.role, 'agent');
    assert.ok(body.id.startsWith('agt_'));
  } finally {
    await pool.end();
  }
});

test('F2-02: wrong issuer signature path yields 401', { skip: !hasEnv }, async () => {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const app = createApp({
    ping: async () => undefined,
    oidc: {
      config: { issuer, audience },
      db: { query: (text, params) => pool.query(text, params) },
      verify: async () => {
        throw new Error('invalid issuer');
      },
    },
  });
  try {
    const res = await app.request('http://localhost/agent/v1/me', {
      headers: { Authorization: 'Bearer not-a-token' },
    });
    assert.equal(res.status, 401);
  } finally {
    await pool.end();
  }
});

test('F2-02: expired token yields 401', async () => {
  const app = createApp({
    ping: async () => undefined,
    oidc: {
      config: { issuer, audience },
      db: {
        query: async () => ({ rows: [] }),
      },
      verify: async () => {
        throw new Error('jwt expired');
      },
    },
  });
  const res = await app.request('http://localhost/agent/v1/me', {
    headers: { Authorization: 'Bearer expired' },
  });
  assert.equal(res.status, 401);
  const body = (await res.json()) as { title: string };
  assert.equal(body.title, 'Unauthenticated');
});

test('F2-02: missing bearer yields 401', async () => {
  const app = createApp({
    ping: async () => undefined,
    oidc: {
      config: { issuer, audience },
      db: { query: async () => ({ rows: [] }) },
    },
  });
  const res = await app.request('http://localhost/agent/v1/me');
  assert.equal(res.status, 401);
});

before(async () => {
  // Ensure Keycloak is up when integration tests run.
  if (!hasEnv) return;
  try {
    await fetch(`${issuer}/.well-known/openid-configuration`);
  } catch {
    // Tests that need Keycloak will fail clearly when fetching tokens.
  }
});

after(() => undefined);
