import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createId, isId } from '../src/index.ts';

test('F1-01: createId uses the prefix and a 32-char hex body', () => {
  const id = createId('agt');
  assert.match(id, /^agt_[0-9a-f]{32}$/);
  assert.equal(isId(id), true);
  assert.equal(isId(id, 'agt'), true);
  assert.equal(isId(id, 'cus'), false);
});

test('F1-01: createId values are unique', () => {
  const a = createId('tkt');
  const b = createId('tkt');
  assert.notEqual(a, b);
});

test('F1-01: isId rejects unknown prefixes and bad shapes', () => {
  assert.equal(isId('xyz_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'), false);
  assert.equal(isId('agt_short'), false);
  assert.equal(isId('agt_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'), false);
});
