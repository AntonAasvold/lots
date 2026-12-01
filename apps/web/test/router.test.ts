import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROUTES, defaultQueuePath, matchRoute } from '../src/router.ts';

test('F3-01: default queue path is mine_open', () => {
  assert.equal(defaultQueuePath(), '/queues/mine_open');
});

test('F3-01: router matches queue, ticket and login paths', () => {
  const queue = matchRoute(ROUTES, '/queues/unassigned');
  assert.equal(queue?.route.name, 'queue');
  assert.equal(queue?.params.queue, 'unassigned');

  const ticket = matchRoute(ROUTES, '/tickets/10042');
  assert.equal(ticket?.route.name, 'ticket');
  assert.equal(ticket?.params.number, '10042');

  const login = matchRoute(ROUTES, '/login');
  assert.equal(login?.route.name, 'login');
});

test('F3-01: unknown path does not match a named route beyond home', () => {
  assert.equal(matchRoute(ROUTES, '/nope'), null);
});
