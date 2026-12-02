import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  autoCloseResolvedTicketsOnce,
  purgeExpiredTicketIdempotencyKeys,
  type SqlClient,
} from '../src/index.ts';

test('TCK-08: autoCloseResolvedTicketsOnce closes due resolved tickets', async () => {
  const updates: unknown[] = [];
  const client: SqlClient = {
    query: async (text, params) => {
      if (text === 'begin' || text === 'commit' || text === 'rollback') {
        return { rows: [] };
      }
      if (text.includes('from tickets.tickets') && text.includes("status = 'resolved'")) {
        return {
          rows: [
            {
              id: 'tkt_old',
              priority: 'normal',
              group_id: 'grp_1',
              assignee_id: null,
              tags: [],
              first_response_at: null,
              resolved_at: '2026-11-01T00:00:00.000Z',
              closed_at: null,
            },
          ],
        };
      }
      if (text.includes('update tickets.tickets')) {
        updates.push(params);
        return { rows: [] };
      }
      if (text.includes('insert into tickets.ticket_events')) {
        assert.equal(params?.[1], 'ticket.closed');
        assert.equal(params?.[2], 'system');
        return { rows: [] };
      }
      if (text.includes('insert into tickets.outbox')) {
        return { rows: [] };
      }
      throw new Error(`unexpected sql: ${text}`);
    },
  };

  const result = await autoCloseResolvedTicketsOnce(client, {
    days: 7,
    now: new Date('2026-12-01T00:00:00.000Z'),
  });
  assert.equal(result.closed, 1);
  assert.equal(updates.length, 1);
  assert.equal((updates[0] as unknown[])[1], 'closed');
});

test('TCK-08: autoCloseResolvedTicketsOnce is a no-op when none are due', async () => {
  const client: SqlClient = {
    query: async (text) => {
      if (text === 'begin' || text === 'commit' || text === 'rollback') {
        return { rows: [] };
      }
      if (text.includes('from tickets.tickets')) {
        return { rows: [] };
      }
      throw new Error(`unexpected sql: ${text}`);
    },
  };
  const result = await autoCloseResolvedTicketsOnce(client, { days: 7 });
  assert.equal(result.closed, 0);
});

test('F6-05: purgeExpiredTicketIdempotencyKeys deletes old rows', async () => {
  let deletedCutoff: string | undefined;
  const client: SqlClient = {
    query: async (text, params) => {
      assert.match(text, /delete from tickets\.idempotency_keys/);
      deletedCutoff = String(params?.[0]);
      return { rows: [], rowCount: 3 };
    },
  };
  const result = await purgeExpiredTicketIdempotencyKeys(client, {
    maxAgeHours: 24,
    now: new Date('2026-12-01T12:00:00.000Z'),
  });
  assert.equal(result.deleted, 3);
  assert.equal(deletedCutoff, '2026-11-30T12:00:00.000Z');
});
