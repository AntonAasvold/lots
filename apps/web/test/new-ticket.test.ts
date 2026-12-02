import assert from 'node:assert/strict';
import { test } from 'node:test';

type Choice =
  | { mode: 'existing'; customer: { id: string; name: string; email?: string | null } }
  | { mode: 'new'; customer: { name: string; email?: string } };

function toCustomerBody(choice: Choice) {
  if (choice.mode === 'existing') {
    return {
      id: choice.customer.id,
      name: choice.customer.name,
      email: choice.customer.email ?? undefined,
    };
  }
  return choice.customer;
}

test('F3-05: create ticket customer payload uses existing id when selected', () => {
  const body = toCustomerBody({
    mode: 'existing',
    customer: { id: 'cus_1', name: 'Ada', email: 'ada@example.com' },
  });
  assert.ok('id' in body && body.id === 'cus_1');
  assert.equal(body.name, 'Ada');
});

test('F3-05: create ticket customer payload omits id for new customers', () => {
  const body = toCustomerBody({
    mode: 'new',
    customer: { name: 'Bo', email: 'bo@example.com' },
  });
  assert.equal('id' in body, false);
  assert.equal(body.name, 'Bo');
});
