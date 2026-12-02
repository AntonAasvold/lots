import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextStatus } from '../src/status-cycle.ts';

test('F3-04: s shortcut advances to first allowed status', () => {
  assert.equal(nextStatus('new'), 'open');
  assert.equal(nextStatus('open'), 'pending_customer');
  assert.equal(nextStatus('resolved'), 'open');
  assert.equal(nextStatus('closed'), null);
});
