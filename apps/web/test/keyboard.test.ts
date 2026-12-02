import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isTypingTarget, nextIndex, prevIndex } from '../src/keyboard.ts';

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

test('WRK: native input/textarea count as typing targets', () => {
  assert.equal(isTypingTarget({ tagName: 'INPUT' } as unknown as EventTarget), true);
  assert.equal(isTypingTarget({ tagName: 'TEXTAREA' } as unknown as EventTarget), true);
  assert.equal(
    isTypingTarget({ tagName: 'DIV', isContentEditable: false } as unknown as EventTarget),
    false,
  );
});

test('WRK: Web Awesome wa-input host counts as typing target (shadow retarget)', () => {
  assert.equal(isTypingTarget({ tagName: 'WA-INPUT' } as unknown as EventTarget), true);
  assert.equal(isTypingTarget({ tagName: 'WA-TEXTAREA' } as unknown as EventTarget), true);
  assert.equal(isTypingTarget({ tagName: 'WA-SELECT' } as unknown as EventTarget), true);
});

test('WRK: composedPath finds nested input behind wa-input host', () => {
  const host = { tagName: 'WA-INPUT' };
  const event = {
    composedPath: () => [{ tagName: 'INPUT' }, host, {}],
  } as unknown as Event;
  assert.equal(isTypingTarget(host as unknown as EventTarget, event), true);
});
