import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  endpointAcceptsEvent,
  toCloudEvent,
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
