import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  WEBHOOK_RETRY_DELAYS_MS,
  endpointAcceptsEvent,
  nextWebhookAttemptAt,
  signWebhookBody,
  toCloudEvent,
  verifyWebhookSignature,
  versionEventType,
  type WebhookEndpoint,
} from '../src/webhooks.ts';

test('F6-01/F6-02: versionEventType appends .v1 once', () => {
  assert.equal(versionEventType('ticket.created'), 'ticket.created.v1');
  assert.equal(versionEventType('ticket.created.v1'), 'ticket.created.v1');
  assert.equal(versionEventType('message.created.v2'), 'message.created.v2');
});

test('F6-02: empty event_types accepts all events', () => {
  const ep = {
    id: 'whk_1',
    api_client_id: 'cli_1',
    url: 'https://example.com/hook',
    secret: 'secret',
    event_types: [],
    active: true,
  } satisfies WebhookEndpoint;
  assert.equal(endpointAcceptsEvent(ep, 'ticket.created.v1'), true);
});

test('F6-02: event_types filter matches versioned names', () => {
  const ep = {
    id: 'whk_1',
    api_client_id: 'cli_1',
    url: 'https://example.com/hook',
    secret: 'secret',
    event_types: ['ticket.created.v1'],
    active: true,
  } satisfies WebhookEndpoint;
  assert.equal(endpointAcceptsEvent(ep, 'ticket.created.v1'), true);
  assert.equal(endpointAcceptsEvent(ep, 'message.created.v1'), false);
});

test('F6-02: toCloudEvent builds CloudEvents 1.0 envelope', () => {
  const event = toCloudEvent({
    id: 'evt_1',
    type: 'ticket.created',
    subject: 'tkt_1',
    time: '2026-12-01T12:00:00.000Z',
    data: { ticket: { id: 'tkt_1' } },
  });
  assert.equal(event.specversion, '1.0');
  assert.equal(event.type, 'ticket.created.v1');
  assert.equal(event.source, '/lots');
  assert.equal(event.subject, 'tkt_1');
});

test('F6-03/NFR-04: signWebhookBody matches SPEC X-Signature form', () => {
  const body = '{"hello":"world"}';
  const header = signWebhookBody('test-secret', body, 1733088000);
  assert.match(header, /^t=1733088000,v1=[0-9a-f]{64}$/);
  assert.equal(verifyWebhookSignature('test-secret', body, header, { nowSec: 1733088000 }), true);
  assert.equal(verifyWebhookSignature('wrong', body, header, { nowSec: 1733088000 }), false);
});

test('F6-03: verifyWebhookSignature rejects stale timestamps (>5 min)', () => {
  const body = '{}';
  const header = signWebhookBody('secret', body, 1000);
  assert.equal(verifyWebhookSignature('secret', body, header, { nowSec: 1000 + 301 }), false);
});

test('F6-03/INT-04: retry schedule is 1m/5m/30m/2h/12h then give up', () => {
  assert.equal(WEBHOOK_RETRY_DELAYS_MS.length, 5);
  const now = new Date('2026-12-01T12:00:00.000Z');
  assert.equal(nextWebhookAttemptAt(1, now)?.toISOString(), '2026-12-01T12:01:00.000Z');
  assert.equal(nextWebhookAttemptAt(2, now)?.toISOString(), '2026-12-01T12:05:00.000Z');
  assert.equal(nextWebhookAttemptAt(3, now)?.toISOString(), '2026-12-01T12:30:00.000Z');
  assert.equal(nextWebhookAttemptAt(4, now)?.toISOString(), '2026-12-01T14:00:00.000Z');
  assert.equal(nextWebhookAttemptAt(5, now)?.toISOString(), '2026-12-02T00:00:00.000Z');
  assert.equal(nextWebhookAttemptAt(6, now), null);
});
