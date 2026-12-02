/**
 * F1-04 / MSG-02 / NFR-03: customer views never expose internal messages or agent fields.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { createId } from '../../modules/common/src/index.ts';

const adminUrl = process.env.TEST_DATABASE_URL;
if (!adminUrl) throw new Error('TEST_DATABASE_URL is missing.');

const admin = new pg.Client({ connectionString: adminUrl });

before(() => admin.connect());
after(() => admin.end());

test('MSG-02: internal message is not visible in customer_messages', async () => {
  await admin.query('begin');
  try {
    const ticketId = createId('tkt');
    const publicId = createId('msg');
    const internalId = createId('msg');
    await admin.query(
      `insert into tickets.tickets (id, subject, customer_id, source, status)
       values ($1, 'Kundärende', 'cus_1', 'portal', 'pending_customer')`,
      [ticketId],
    );
    await admin.query(
      `insert into tickets.messages (id, ticket_id, body, internal, author_type, author_display_name)
       values ($1, $2, 'Hej kund', false, 'agent', 'Alex Agent')`,
      [publicId, ticketId],
    );
    await admin.query(
      `insert into tickets.messages (id, ticket_id, body, internal, author_type, author_display_name)
       values ($1, $2, 'intern anteckning hemlig', true, 'agent', 'Alex Agent')`,
      [internalId, ticketId],
    );

    const { rows } = await admin.query<{ id: string; body: string }>(
      `select id, body from tickets.customer_messages where ticket_id = $1 order by created_at`,
      [ticketId],
    );
    assert.deepEqual(
      rows.map((r) => r.id),
      [publicId],
    );
    assert.equal(rows.some((r) => r.body.includes('intern')), false);
  } finally {
    await admin.query('rollback');
  }
});

test('NFR-03: customer_tickets maps status and omits assignee/group', async () => {
  await admin.query('begin');
  try {
    const ticketId = createId('tkt');
    await admin.query(
      `insert into tickets.tickets
         (id, subject, customer_id, source, status, assignee_id, group_id)
       values ($1, 'Ämne', 'cus_1', 'api', 'open', 'agt_secret', 'grp_secret')`,
      [ticketId],
    );
    const { rows } = await admin.query<Record<string, unknown>>(
      `select * from tickets.customer_tickets where id = $1`,
      [ticketId],
    );
    assert.equal(rows[0]?.status, 'in_progress');
    assert.equal('assignee_id' in (rows[0] ?? {}), false);
    assert.equal('group_id' in (rows[0] ?? {}), false);
    assert.equal('search' in (rows[0] ?? {}), false);
  } finally {
    await admin.query('rollback');
  }
});
