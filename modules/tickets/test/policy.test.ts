import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canReadInternalMessages,
  canReadTicket,
  canUpdateTicket,
  type TicketAccess,
} from '../src/policy.ts';

const ticket: TicketAccess = {
  id: 'tkt_1',
  group_id: 'grp_support',
  assignee_id: 'agt_anna',
  customer_id: 'cus_1',
  api_client_id: 'cli_portal',
};

test('NFR-01: admin can read any ticket', () => {
  assert.equal(
    canReadTicket({ type: 'agent', id: 'agt_admin', role: 'admin', group_ids: [] }, ticket),
    true,
  );
});

test('NFR-01: agent without group sees no unassigned foreign tickets', () => {
  assert.equal(
    canReadTicket({ type: 'agent', id: 'agt_lone', role: 'agent', group_ids: [] }, ticket),
    false,
  );
});

test('NFR-01: agent sees tickets in their groups or assigned to them', () => {
  assert.equal(
    canReadTicket(
      { type: 'agent', id: 'agt_bob', role: 'agent', group_ids: ['grp_support'] },
      ticket,
    ),
    true,
  );
  assert.equal(
    canReadTicket(
      { type: 'agent', id: 'agt_anna', role: 'agent', group_ids: [] },
      ticket,
    ),
    true,
  );
});

test('INT-05: integration client only sees own tickets', () => {
  assert.equal(
    canReadTicket(
      { type: 'integration', api_client_id: 'cli_portal', scopes: ['tickets:read'] },
      ticket,
    ),
    true,
  );
  assert.equal(
    canReadTicket(
      { type: 'integration', api_client_id: 'cli_other', scopes: ['tickets:read'] },
      ticket,
    ),
    false,
  );
});

test('NFR-01: customer only sees own tickets for their portal client', () => {
  assert.equal(
    canReadTicket(
      { type: 'customer', api_client_id: 'cli_portal', customer_id: 'cus_1' },
      ticket,
    ),
    true,
  );
  assert.equal(
    canReadTicket(
      { type: 'customer', api_client_id: 'cli_portal', customer_id: 'cus_other' },
      ticket,
    ),
    false,
  );
  assert.equal(canUpdateTicket({ type: 'customer', api_client_id: 'cli_portal', customer_id: 'cus_1' }, ticket), false);
});

test('MSG-02: customers never read internal messages; integrations need scope', () => {
  assert.equal(canReadInternalMessages({ type: 'customer', api_client_id: 'cli_portal', customer_id: 'cus_1' }), false);
  assert.equal(
    canReadInternalMessages({ type: 'integration', api_client_id: 'cli_portal', scopes: ['tickets:read'] }),
    false,
  );
  assert.equal(
    canReadInternalMessages({
      type: 'integration',
      api_client_id: 'cli_portal',
      scopes: ['tickets:internal'],
    }),
    true,
  );
});
