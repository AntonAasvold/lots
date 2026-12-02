/**
 * F1-01: identity and customers tables, including unique (api_client_id, external_ref).
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { createId } from '../../modules/common/src/index.ts';

const adminUrl = process.env.TEST_DATABASE_URL;
if (!adminUrl) {
  throw new Error('TEST_DATABASE_URL is missing. Copy .env.example to .env and run npm run migrate.');
}

const admin = new pg.Client({ connectionString: adminUrl });

before(async () => {
  await admin.connect();
});

after(async () => {
  await admin.end();
});

async function inTx(fn: () => Promise<void>): Promise<void> {
  await admin.query('begin');
  try {
    await fn();
  } finally {
    await admin.query('rollback');
  }
}

test('F1-01: identity_service can insert an agent and group membership', async () => {
  const identityUrl = adminUrl.replace(
    'postgres://lots:lots@',
    'postgres://identity_service:identity_service@',
  );
  const db = new pg.Client({ connectionString: identityUrl });
  await db.connect();
  try {
    await db.query('begin');
    const agentId = createId('agt');
    const groupId = createId('grp');
    await db.query(
      `insert into identity.agents (id, issuer, subject, display_name, email, role)
       values ($1, $2, $3, $4, $5, 'agent')`,
      [agentId, 'http://example.com/realms/lots', 'sub-1', 'Alex Agent', 'agent1@example.com'],
    );
    await db.query(
      `insert into identity.groups (id, name, description) values ($1, $2, $3)`,
      [groupId, 'Support', 'First line'],
    );
    await db.query(`insert into identity.group_members (group_id, agent_id) values ($1, $2)`, [
      groupId,
      agentId,
    ]);
    const { rows } = await db.query(`select agent_id from identity.group_members where group_id = $1`, [
      groupId,
    ]);
    assert.equal(rows[0]?.agent_id, agentId);
    await db.query('rollback');
  } finally {
    await db.end();
  }
});

test('F1-01: customers unique on (api_client_id, external_ref) including null client', async () => {
  await inTx(async () => {
    const a = createId('cus');
    const b = createId('cus');
    await admin.query(
      `insert into customers.customers (id, api_client_id, external_ref, name, email)
       values ($1, null, 'ext-1', 'Ada Customer', 'ada@example.com')`,
      [a],
    );
    await admin.query('savepoint s');
    await assert.rejects(
      () =>
        admin.query(
          `insert into customers.customers (id, api_client_id, external_ref, name)
           values ($1, null, 'ext-1', 'Duplicate')`,
          [b],
        ),
      (err: { code?: string }) => err.code === '23505',
    );
    await admin.query('rollback to savepoint s');

    const c = createId('cus');
    const d = createId('cus');
    await admin.query(
      `insert into customers.customers (id, api_client_id, external_ref, name)
       values ($1, 'cli_a', 'ext-1', 'Portal A')`,
      [c],
    );
    await admin.query(
      `insert into customers.customers (id, api_client_id, external_ref, name)
       values ($1, 'cli_b', 'ext-1', 'Portal B')`,
      [d],
    );
  });
});
