import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TicketStore } from '../src/data/store.ts';

test('F3-02: store keeps queue tickets and applies ticket.changed', () => {
  const store = new TicketStore();
  const events: string[] = [];
  store.subscribe((e) => events.push(e.type));

  store.setQueue('mine_open', [
    {
      id: 'tkt_1',
      number: 10001,
      subject: 'Hej',
      status: 'open',
      priority: 'normal',
      customer_id: 'cus_1',
      updated_at: '2026-01-01T00:00:00.000Z',
      created_at: '2026-01-01T00:00:00.000Z',
    },
  ]);
  assert.equal(store.getQueue('mine_open').length, 1);

  store.applyTicketChanged({ ticket_id: 'tkt_1', status: 'resolved' });
  assert.equal(store.getQueue('mine_open')[0]?.status, 'resolved');
  assert.ok(events.includes('tickets.set'));
  assert.ok(events.includes('ticket.changed'));
});

test('F3-02: notification events are forwarded to subscribers', () => {
  const store = new TicketStore();
  let seen = false;
  store.subscribe((e) => {
    if (e.type === 'notification.created' && e.id === 'ntf_1') seen = true;
  });
  store.applyNotification({
    id: 'ntf_1',
    ticket_id: 'tkt_1',
    notificationType: 'ticket.assigned',
  });
  assert.equal(seen, true);
});
