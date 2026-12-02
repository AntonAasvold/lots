import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('UI mobile: shell uses drawer nav under 800px breakpoint', () => {
  const app = readFileSync(new URL('../src/tk-app.ts', import.meta.url), 'utf8');
  assert.match(app, /@media \(max-width: 800px\)/);
  assert.match(app, /nav-open/);
  assert.match(app, /nav-backdrop/);
  assert.match(app, /tk-toggle-nav/);
});

test('UI mobile: ticket details are collapsible under 960px', () => {
  const view = readFileSync(new URL('../src/components/tk-ticket-view.ts', import.meta.url), 'utf8');
  assert.match(view, /@media \(max-width: 960px\)/);
  assert.match(view, /details-toggle/);
  assert.match(view, /show-details/);
  assert.match(view, /showDetails/);
});
