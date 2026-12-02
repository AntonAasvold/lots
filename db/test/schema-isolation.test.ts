/**
 * F0-03: a module role must not be able to read another module's schema.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';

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

test('F0-03: migrations created the four module schemas and extensions', async () => {
  const schemas = await admin.query<{ schema_name: string }>(
    `select schema_name
       from information_schema.schemata
      where schema_name = any($1::text[])
      order by schema_name`,
    [['customers', 'identity', 'integrations', 'tickets']],
  );
  assert.deepEqual(
    schemas.rows.map((r) => r.schema_name),
    ['customers', 'identity', 'integrations', 'tickets'],
  );

  const extensions = await admin.query<{ extname: string }>(
    `select extname from pg_extension where extname = any($1::text[]) order by extname`,
    [['pg_trgm', 'pgcrypto', 'unaccent']],
  );
  assert.deepEqual(
    extensions.rows.map((r) => r.extname),
    ['pg_trgm', 'pgcrypto', 'unaccent'],
  );
});

test('F0-03: tickets_service cannot use the identity schema', async () => {
  const ticketsUrl = adminUrl.replace(
    'postgres://lots:lots@',
    'postgres://tickets_service:tickets_service@',
  );

  const tickets = new pg.Client({ connectionString: ticketsUrl });
  await tickets.connect();
  try {
    const usage = await tickets.query<{ has: boolean }>(
      `select has_schema_privilege(current_user, 'identity', 'USAGE') as has`,
    );
    assert.equal(usage.rows[0]?.has, false);

    await assert.rejects(
      () => tickets.query('create table identity.should_fail (id text primary key)'),
      (err: { code?: string }) => err.code === '42501',
    );
  } finally {
    await tickets.end();
  }
});

test('F0-03: identity_service can use its own schema but not tickets', async () => {
  const identityUrl = adminUrl.replace(
    'postgres://lots:lots@',
    'postgres://identity_service:identity_service@',
  );
  const identity = new pg.Client({ connectionString: identityUrl });
  await identity.connect();
  try {
    const own = await identity.query<{ has: boolean }>(
      `select has_schema_privilege(current_user, 'identity', 'USAGE') as has`,
    );
    assert.equal(own.rows[0]?.has, true);

    const other = await identity.query<{ has: boolean }>(
      `select has_schema_privilege(current_user, 'tickets', 'USAGE') as has`,
    );
    assert.equal(other.rows[0]?.has, false);
  } finally {
    await identity.end();
  }
});
