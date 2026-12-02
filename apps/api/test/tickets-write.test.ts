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

test('TCK-04/TCK-05/TCK-06/MSG-07: create, patch, message and idempotency', {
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

  const token = await fetchToken('admin');
  const auth = { Authorization: `Bearer ${token}` };
  let ticketId: string | undefined;
  let customerId: string | undefined;

  try {
    const missingKey = await app.request('http://localhost/agent/v1/tickets', {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subject: 'Saknar nyckel',
        customer: { name: 'X' },
      }),
    });
    assert.equal(missingKey.status, 400);

    const createBody = {
      subject: 'Ny fakturafråga',
      description: 'Kunden undrar över faktura 42',
      priority: 'high',
      tags: ['faktura', 'prio'],
      customer: {
        name: 'Beda Byrå',
        email: 'beda@example.com',
      },
    };
    const createRes = await app.request('http://localhost/agent/v1/tickets', {
      method: 'POST',
      headers: {
        ...auth,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'f2-04-create-1',
      },
      body: JSON.stringify(createBody),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      id: string;
      number: number;
      customer_id: string;
      group_id: string | null;
      tags: string[];
      status: string;
      priority: string;
    };
    ticketId = created.id;
    customerId = created.customer_id;
    assert.equal(created.status, 'new');
    assert.equal(created.priority, 'high');
    assert.deepEqual(created.tags, ['faktura', 'prio']);

    const replay = await app.request('http://localhost/agent/v1/tickets', {
      method: 'POST',
      headers: {
        ...auth,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'f2-04-create-1',
      },
      body: JSON.stringify(createBody),
    });
    assert.equal(replay.status, 201);
    const replayed = (await replay.json()) as { id: string; number: number };
    assert.equal(replayed.id, created.id);
    assert.equal(replayed.number, created.number);

    const conflict = await app.request('http://localhost/agent/v1/tickets', {
      method: 'POST',
      headers: {
        ...auth,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'f2-04-create-1',
      },
      body: JSON.stringify({ ...createBody, subject: 'Annan body' }),
    });
    assert.equal(conflict.status, 409);

    const patchRes = await app.request(`http://localhost/agent/v1/tickets/${created.number}`, {
      method: 'PATCH',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'open',
        assignee_id: null,
        tags: ['faktura', 'uppföljning'],
      }),
    });
    assert.equal(patchRes.status, 200);
    const patched = (await patchRes.json()) as {
      status: string;
      tags: string[];
      assignee_id: string | null;
    };
    assert.equal(patched.status, 'open');
    assert.equal(patched.assignee_id, null);
    assert.deepEqual(patched.tags, ['faktura', 'uppföljning']);

    const badTransition = await app.request(
      `http://localhost/agent/v1/tickets/${created.number}`,
      {
        method: 'PATCH',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'new' }),
      },
    );
    assert.equal(badTransition.status, 409);

    const msgRes = await app.request(
      `http://localhost/agent/v1/tickets/${created.number}/messages`,
      {
        method: 'POST',
        headers: {
          ...auth,
          'Content-Type': 'application/json',
          'Idempotency-Key': 'f2-04-msg-1',
        },
        body: JSON.stringify({ body: 'Hej, vi tittar på fakturan.', internal: false }),
      },
    );
    assert.equal(msgRes.status, 201);
    const message = (await msgRes.json()) as {
      id: string;
      internal: boolean;
      author_type: string;
    };
    assert.equal(message.internal, false);
    assert.equal(message.author_type, 'agent');

    const afterMsg = await app.request(`http://localhost/agent/v1/tickets/${created.number}`, {
      headers: auth,
    });
    assert.equal(afterMsg.status, 200);
    const detail = (await afterMsg.json()) as {
      first_response_at: string | null;
      messages: Array<{ id: string; internal: boolean }>;
    };
    assert.ok(detail.first_response_at);
    assert.ok(detail.messages.some((m) => m.id === message.id));

    const internalRes = await app.request(
      `http://localhost/agent/v1/tickets/${created.number}/messages`,
      {
        method: 'POST',
        headers: {
          ...auth,
          'Content-Type': 'application/json',
          'Idempotency-Key': 'f2-04-msg-internal',
        },
        body: JSON.stringify({ body: 'Intern anteckning', internal: true }),
      },
    );
    assert.equal(internalRes.status, 201);
    const internalMsg = (await internalRes.json()) as { internal: boolean };
    assert.equal(internalMsg.internal, true);

    const groups = await pool.query<{ id: string }>(
      `select id from identity.groups where active = true order by id`,
    );
    assert.ok(groups.rows.length >= 1, 'seed groups required for TCK-05 group change');
    const otherGroup =
      groups.rows.find((g) => g.id !== created.group_id)?.id ?? groups.rows[0]!.id;
    const groupPatch = await app.request(`http://localhost/agent/v1/tickets/${created.number}`, {
      method: 'PATCH',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ group_id: otherGroup, assignee_id: null }),
    });
    assert.equal(groupPatch.status, 200);
    const moved = (await groupPatch.json()) as {
      group_id: string | null;
      assignee_id: string | null;
    };
    assert.equal(moved.group_id, otherGroup);
    assert.equal(moved.assignee_id, null);
  } finally {
    if (ticketId) {
      await pool.query(`delete from tickets.idempotency_keys where response::text like $1`, [
        `%${ticketId}%`,
      ]);
      await pool.query(`delete from tickets.outbox where subject = $1`, [ticketId]);
      await pool.query(`delete from tickets.ticket_events where ticket_id = $1`, [ticketId]);
      await pool.query(`delete from tickets.messages where ticket_id = $1`, [ticketId]);
      await pool.query(`delete from tickets.tickets where id = $1`, [ticketId]);
    }
    if (customerId) {
      await pool.query(`delete from customers.customers where id = $1`, [customerId]);
    }
    await pool.end();
  }
});
