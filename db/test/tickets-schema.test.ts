/**
 * F1-02: tickets schema, sequence, append-only grants, search/notify triggers.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { createId } from '../../modules/common/src/index.ts';

const adminUrl = process.env.TEST_DATABASE_URL;
if (!adminUrl) {
  throw new Error('TEST_DATABASE_URL is missing.');
}

const admin = new pg.Client({ connectionString: adminUrl });
const ticketsUrl = adminUrl.replace(
  'postgres://lots:lots@',
  'postgres://tickets_service:tickets_service@',
);

before(async () => {
  await admin.connect();
});

after(async () => {
  await admin.end();
});

test('F1-02: ticket numbers start at 10001', async () => {
  await admin.query('begin');
  try {
    const id = createId('tkt');
    const { rows } = await admin.query<{ number: string }>(
      `insert into tickets.tickets (id, subject, customer_id, source)
       values ($1, 'Hello', 'cus_test', 'ui')
       returning number::text`,
      [id],
    );
    assert.ok(Number(rows[0]?.number) >= 10001);
  } finally {
    await admin.query('rollback');
  }
});

test('F1-02: tickets_service cannot update or delete messages (MSG append-only)', async () => {
  const db = new pg.Client({ connectionString: ticketsUrl });
  await db.connect();
  try {
    await db.query('begin');
    const ticketId = createId('tkt');
    const messageId = createId('msg');
    await db.query(
      `insert into tickets.tickets (id, subject, customer_id, source)
       values ($1, 'Append only', 'cus_test', 'ui')`,
      [ticketId],
    );
    await db.query(
      `insert into tickets.messages (id, ticket_id, body, internal, author_type)
       values ($1, $2, 'note', false, 'agent')`,
      [messageId, ticketId],
    );

    await db.query('savepoint s1');
    await assert.rejects(
      () => db.query(`update tickets.messages set body = 'hacked' where id = $1`, [messageId]),
      (err: { code?: string }) => err.code === '42501',
    );
    await db.query('rollback to savepoint s1');

    await db.query('savepoint s2');
    await assert.rejects(
      () => db.query(`delete from tickets.messages where id = $1`, [messageId]),
      (err: { code?: string }) => err.code === '42501',
    );
    await db.query('rollback to savepoint s2');

    await db.query('savepoint s3');
    await assert.rejects(
      () => db.query(`delete from tickets.ticket_events where ticket_id = $1`, [ticketId]),
      (err: { code?: string }) => err.code === '42501',
    );
    await db.query('rollback to savepoint s3');

    await db.query('rollback');
  } finally {
    await db.end();
  }
});

test('F1-02: inserting a public message updates search', async () => {
  await admin.query('begin');
  try {
    const ticketId = createId('tkt');
    await admin.query(
      `insert into tickets.tickets (id, subject, description, customer_id, source)
       values ($1, 'Sökbart ämne', 'beskrivning', 'cus_test', 'ui')`,
      [ticketId],
    );
    await admin.query(
      `insert into tickets.messages (id, ticket_id, body, internal, author_type)
       values ($1, $2, 'unikfras123', false, 'customer')`,
      [createId('msg'), ticketId],
    );
    const { rows } = await admin.query<{ found: boolean }>(
      `select (search @@ plainto_tsquery('swedish', 'unikfras123')) as found
         from tickets.tickets where id = $1`,
      [ticketId],
    );
    assert.equal(rows[0]?.found, true);
  } finally {
    await admin.query('rollback');
  }
});
