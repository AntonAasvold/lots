import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  clientHasScope,
  hashApiKey,
  parseApiKey,
  type ApiClient,
} from '../src/api-keys.ts';
import { createRateLimiter } from '../src/rate-limit.ts';

test('NFR-04: parseApiKey accepts tk_live_<prefix>_<secret>', () => {
  const parsed = parseApiKey('tk_live_seed_lotsdemo-secret-value');
  assert.ok(parsed);
  assert.equal(parsed.prefix, 'seed');
  assert.equal(parsed.secret, 'lotsdemo-secret-value');
});

test('NFR-04: parseApiKey rejects malformed keys', () => {
  assert.equal(parseApiKey('bearer tk_live_x_y'), null);
  assert.equal(parseApiKey('tk_test_seed_x'), null);
  assert.equal(parseApiKey('tk_live_onlyprefix'), null);
});

test('NFR-04: hashApiKey is stable sha256 hex', () => {
  const h = hashApiKey('tk_live_seed_lotsdemo-secret-value');
  assert.match(h, /^[a-f0-9]{64}$/);
  assert.equal(h, hashApiKey('tk_live_seed_lotsdemo-secret-value'));
});

test('NFR-04: clientHasScope checks scopes array', () => {
  const client: ApiClient = {
    id: 'cli_1',
    name: 'Demo',
    key_prefix: 'seed',
    scopes: ['tickets:read'],
    default_group_id: null,
    active: true,
    last_used_at: null,
  };
  assert.equal(clientHasScope(client, 'tickets:read'), true);
  assert.equal(clientHasScope(client, 'tickets:write'), false);
});

test('NFR-06: rate limiter allows 60 then blocks with retry_after', () => {
  let t = 1_000_000;
  const limiter = createRateLimiter({ limit: 3, windowMs: 60_000, now: () => t });
  assert.equal(limiter.check('cli_a').ok, true);
  assert.equal(limiter.check('cli_a').ok, true);
  assert.equal(limiter.check('cli_a').ok, true);
  const blocked = limiter.check('cli_a');
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.ok(blocked.retry_after_sec >= 1);
  assert.equal(limiter.check('cli_b').ok, true);
  t += 60_001;
  assert.equal(limiter.check('cli_a').ok, true);
});
