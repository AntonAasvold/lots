import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ALLOWED_TRANSITIONS,
  InvalidStatusTransitionError,
  TICKET_STATUSES,
  applyCustomerReply,
  applyPublicAgentReply,
  assertTransition,
  canTransition,
  transitionTicket,
  type TicketState,
} from '../src/index.ts';

function ticket(overrides: Partial<TicketState> = {}): TicketState {
  return {
    status: 'new',
    first_response_at: null,
    resolved_at: null,
    closed_at: null,
    ...overrides,
  };
}

test('TCK-02: every status lists only known targets', () => {
  for (const from of TICKET_STATUSES) {
    for (const to of ALLOWED_TRANSITIONS[from]) {
      assert.ok(TICKET_STATUSES.includes(to));
      assert.equal(canTransition(from, to), true);
    }
  }
});

test('TCK-02: all allowed transitions succeed', () => {
  for (const from of TICKET_STATUSES) {
    for (const to of ALLOWED_TRANSITIONS[from]) {
      assert.equal(transitionTicket(ticket({ status: from }), to).status, to);
    }
  }
});

test('TCK-02: at least three illegal transitions are rejected', () => {
  const illegal: Array<[TicketState['status'], TicketState['status']]> = [
    ['closed', 'open'],
    ['closed', 'resolved'],
    ['resolved', 'new'],
    ['open', 'new'],
  ];
  for (const [from, to] of illegal) {
    assert.equal(canTransition(from, to), false);
    assert.throws(() => assertTransition(from, to), InvalidStatusTransitionError);
  }
});

test('TCK-09: closed cannot be reopened', () => {
  assert.throws(
    () => transitionTicket(ticket({ status: 'closed' }), 'open'),
    (err: unknown) => err instanceof InvalidStatusTransitionError && err.from === 'closed',
  );
});

test('MSG-06: customer reply on pending_customer sets open', () => {
  const next = applyCustomerReply(ticket({ status: 'pending_customer' }), '2026-12-01T12:00:00.000Z');
  assert.equal(next.status, 'open');
});

test('MSG-06: customer reply on closed is rejected', () => {
  assert.throws(
    () => applyCustomerReply(ticket({ status: 'closed' })),
    InvalidStatusTransitionError,
  );
});

test('MSG-07: first public agent reply sets first_response_at and opens new', () => {
  const at = '2026-12-01T12:00:00.000Z';
  const next = applyPublicAgentReply(ticket({ status: 'new' }), at);
  assert.equal(next.status, 'open');
  assert.equal(next.first_response_at, at);

  const again = applyPublicAgentReply(next, '2026-12-01T13:00:00.000Z');
  assert.equal(again.first_response_at, at);
});
