import assert from 'node:assert/strict';
import { test } from 'node:test';
import { workspace } from '../src/index.ts';

test('storage workspace exports its name', () => {
  assert.equal(workspace, 'storage');
});
