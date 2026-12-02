import assert from 'node:assert/strict';
import { test } from 'node:test';
import { workspace } from '../src/index.ts';

test('identity workspace exports its name', () => {
  assert.equal(workspace, 'identity');
});
