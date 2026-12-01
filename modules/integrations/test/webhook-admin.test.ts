import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  InvalidWebhookError,
  createWebhookEndpoint,
  updateWebhookEndpoint,
} from '../src/webhook-admin.ts';
import type { SqlClient } from '../src/sql.ts';

function mockClient(handlers: {
  query: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
}): SqlClient {
  return { query: handlers.query };
}

test('F6-04: createWebhookEndpoint rejects short secret', async () => {
  const client = mockClient({
    query: async () => ({ rows: [{ id: 'cli_1' }] }),
  });
  await assert.rejects(
    () =>
      createWebhookEndpoint(client, {
        api_client_id: 'cli_1',
        url: 'https://example.com/hooks',
        event_types: ['ticket.created.v1'],
        secret: 'too-short',
      }),
    (err: unknown) => err instanceof InvalidWebhookError && /secret/.test(err.message),
  );
});

test('F6-04: createWebhookEndpoint rejects unknown event type', async () => {
  const client = mockClient({
    query: async () => ({ rows: [{ id: 'cli_1' }] }),
  });
  await assert.rejects(
    () =>
      createWebhookEndpoint(client, {
        api_client_id: 'cli_1',
        url: 'https://example.com/hooks',
        event_types: ['ticket.exploded.v1'],
        secret: 'whsec_0123456789abcd',
      }),
    (err: unknown) => err instanceof InvalidWebhookError && /unknown event/.test(err.message),
  );
});

test('F6-04: createWebhookEndpoint inserts when client exists', async () => {
  const calls: { text: string; params?: unknown[] }[] = [];
  const client = mockClient({
    query: async (text, params) => {
      calls.push({ text, params });
      if (text.includes('from integrations.api_clients')) {
        return { rows: [{ id: 'cli_1' }] };
      }
      return {
        rows: [
          {
            id: 'whk_test',
            api_client_id: 'cli_1',
            url: 'https://example.com/hooks',
            event_types: ['ticket.created.v1'],
            active: true,
          },
        ],
      };
    },
  });
  const created = await createWebhookEndpoint(client, {
    api_client_id: 'cli_1',
    url: 'https://example.com/hooks',
    event_types: ['ticket.created.v1'],
    secret: 'whsec_0123456789abcd',
  });
  assert.equal(created.api_client_id, 'cli_1');
  assert.equal(created.url, 'https://example.com/hooks');
  assert.ok(calls.some((c) => c.text.includes('insert into integrations.webhook_endpoints')));
});

test('F6-04: updateWebhookEndpoint rejects invalid url', async () => {
  const client = mockClient({
    query: async (text) => {
      if (text.includes('select id, api_client_id')) {
        return {
          rows: [
            {
              id: 'whk_1',
              api_client_id: 'cli_1',
              url: 'https://example.com/hooks',
              event_types: ['ticket.created.v1'],
              active: true,
            },
          ],
        };
      }
      return { rows: [] };
    },
  });
  await assert.rejects(
    () => updateWebhookEndpoint(client, 'whk_1', { url: 'ftp://example.com/x' }),
    (err: unknown) => err instanceof InvalidWebhookError && /http/.test(err.message),
  );
});
