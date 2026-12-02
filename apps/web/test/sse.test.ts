import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TicketStore } from '../src/data/store.ts';

test('F3-02: SSE payload handler updates store via ticket.changed shape', async () => {
  // Exercise store contract used by sse.ts without a live EventSource.
  const store = new TicketStore();
  store.setQueue('all', [
    {
      id: 'tkt_abc',
      number: 42,
      subject: 'x',
      status: 'open',
      priority: 'low',
      customer_id: 'cus_x',
      updated_at: '2026-01-01T00:00:00.000Z',
      created_at: '2026-01-01T00:00:00.000Z',
    },
  ]);
  store.applyTicketChanged({ ticket_id: 'tkt_abc', number: 42, status: 'pending_customer' });
  assert.equal(store.getQueue('all')[0]?.status, 'pending_customer');
});
