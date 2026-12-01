/**
 * F1-06 / INT-01 / NFR-10: ticket + events + outbox share one transaction.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { createId } from '@lots/common';
import { insertTicketWithEventAndOutbox, withTransaction } from '../src/index.ts';

const adminUrl = process.env.TEST_DATABASE_URL;
if (!adminUrl) throw new Error('TEST_DATABASE_URL is missing.');

const ticketsUrl = adminUrl.replace(
  'postgres://lots:lots@',
  'postgres://tickets_service:tickets_service@',
);

const db = new pg.Client({ connectionString: ticketsUrl });
const admin = new pg.Client({ connectionString: adminUrl });

before(async () => {
  await db.connect();
  await admin.connect();
});

after(async () => {
  await db.end();
  await admin.end();
});

test('INT-01: creating a ticket writes ticket_events and outbox together', async () => {
  const created = await withTransaction(db, (tx) =>
    insertTicketWithEventAndOutbox(tx, {
      subject: 'Transaktionstest',
      customer_id: createId('cus'),
      source: 'ui',
      actor_type: 'agent',
      actor_id: createId('agt'),
    }),
  );

  const events = await db.query(`select type from tickets.ticket_events where ticket_id = $1`, [
    created.id,
  ]);
  const outbox = await db.query(`select type, subject from tickets.outbox where subject = $1`, [
    created.id,
  ]);
  assert.equal(events.rows[0]?.type, 'ticket.created');
  assert.equal(outbox.rows[0]?.type, 'ticket.created');

  // Cleanup as owner: service role has no DELETE on ticket_events.
  await admin.query(`delete from tickets.outbox where subject = $1`, [created.id]);
  await admin.query(`delete from tickets.ticket_events where ticket_id = $1`, [created.id]);
  await admin.query(`delete from tickets.tickets where id = $1`, [created.id]);
});

test('NFR-10: outbox failure rolls back the ticket change', async () => {
  const customerId = createId('cus');
  await assert.rejects(
    () =>
      withTransaction(db, (tx) =>
        insertTicketWithEventAndOutbox(
          tx,
          {
            subject: 'Should roll back',
            customer_id: customerId,
            source: 'api',
            actor_type: 'integration',
          },
          {
            writeOutbox: async () => {
              throw new Error('outbox write failed');
            },
          },
        ),
      ),
    /outbox write failed/,
  );

  const { rows } = await db.query(`select id from tickets.tickets where customer_id = $1`, [
    customerId,
  ]);
  assert.equal(rows.length, 0);
});
