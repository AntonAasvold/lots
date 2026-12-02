import assert from 'node:assert/strict';
import { test } from 'node:test';
import { priorityBadgeVariant, statusBadgeVariant } from '../src/badge-variants.ts';

test('F3-WA: statusBadgeVariant maps ticket statuses to WA variants', () => {
  assert.equal(statusBadgeVariant('new'), 'brand');
  assert.equal(statusBadgeVariant('pending_customer'), 'warning');
  assert.equal(statusBadgeVariant('resolved'), 'success');
  assert.equal(statusBadgeVariant('closed'), 'neutral');
});

test('F3-WA: priorityBadgeVariant highlights high and urgent', () => {
  assert.equal(priorityBadgeVariant('urgent'), 'danger');
  assert.equal(priorityBadgeVariant('high'), 'warning');
  assert.equal(priorityBadgeVariant('normal'), 'neutral');
});
