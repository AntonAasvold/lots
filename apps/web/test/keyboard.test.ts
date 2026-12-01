import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextIndex, prevIndex } from '../src/keyboard.ts';

test('WRK/F3-03: j moves selection down and clamps at end', () => {
  assert.equal(nextIndex(-1, 3), 0);
  assert.equal(nextIndex(0, 3), 1);
  assert.equal(nextIndex(2, 3), 2);
  assert.equal(nextIndex(0, 0), -1);
});

test('WRK/F3-03: k moves selection up and clamps at start', () => {
  assert.equal(prevIndex(-1, 3), 0);
  assert.equal(prevIndex(2, 3), 1);
  assert.equal(prevIndex(0, 3), 0);
});
