import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { MemoryObjectStore } from '@lots/storage';
import { createApp } from '../src/app.ts';

const rawKey = 'tk_live_att_lotsdemo-secret-value';
const keyHash = createHash('sha256').update(rawKey, 'utf8').digest('hex');

function mockDb(ticketId = 'tkt_att000000000000000000000001') {
  const attachments: Array<Record<string, unknown>> = [];
  const events: unknown[] = [];
  return {
    attachments,
    events,
    db: {
      query: async (text: string, params?: unknown[]) => {
        if (text.includes('from integrations.api_clients') && text.includes('key_prefix')) {
          if (params?.[0] !== 'att') return { rows: [] };
          return {
            rows: [
              {
                id: 'cli_attportal00000000000000000001',
                name: 'Bilageportal',
                key_prefix: 'att',
                key_hash: keyHash,
                scopes: ['tickets:read', 'tickets:write'],
                default_group_id: null,
                active: true,
                last_used_at: null,
              },
            ],
          };
        }
        if (text.includes('update integrations.api_clients set last_used_at')) {
          return { rows: [] };
        }
        if (text.includes('select * from tickets.tickets where id = $1 and api_client_id = $2')) {
          if (params?.[0] !== ticketId || params?.[1] !== 'cli_attportal00000000000000000001') {
            return { rows: [] };
          }
          return {
            rows: [
              {
                id: ticketId,
                number: 12001,
                subject: 'Med bilaga',
                description: '',
                status: 'open',
                priority: 'normal',
                group_id: null,
                assignee_id: null,
                customer_id: 'cus_att000000000000000000000001',
                api_client_id: 'cli_attportal00000000000000000001',
                external_ref: 'att-1',
                source: 'api',
                tags: [],
                metadata: {},
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                first_response_at: null,
                resolved_at: null,
                closed_at: null,
              },
            ],
          };
        }
        if (text === 'begin' || text === 'commit' || text === 'rollback') return { rows: [] };
        if (text.includes('insert into tickets.attachments')) {
          attachments.push({
            id: params?.[0],
            ticket_id: params?.[1],
            storage_key: params?.[3],
            filename: params?.[4],
            mime_type: params?.[5],
            size_bytes: params?.[6],
            status: 'pending',
          });
          return {
            rows: [
              {
                id: params?.[0],
                ticket_id: params?.[1],
                message_id: params?.[2],
                storage_key: params?.[3],
                filename: params?.[4],
                mime_type: params?.[5],
                size_bytes: params?.[6],
                status: 'pending',
                created_at: new Date().toISOString(),
              },
            ],
          };
        }
        if (text.includes('insert into tickets.ticket_events')) {
          events.push(params);
          return { rows: [] };
        }
        if (text.includes('insert into tickets.outbox')) {
          return { rows: [] };
        }
        if (text.includes('from integrations.idempotency_keys')) {
          return { rows: [] };
        }
        if (text.includes('insert into integrations.idempotency_keys')) {
          return { rows: [] };
        }
        if (text.includes('select id, name, email, phone, external_ref')) {
          return {
            rows: [
              {
                id: 'cus_att000000000000000000000001',
                name: 'Kund',
                email: null,
                phone: null,
                external_ref: 'c1',
                created_at: new Date().toISOString(),
              },
            ],
          };
        }
        if (text.includes('from tickets.messages')) return { rows: [] };
        if (text.includes('from tickets.attachments')) {
          return { rows: attachments };
        }
        throw new Error(`unexpected sql: ${text}`);
      },
    },
  };
}

test('F4-05/MSG-05: POST /api/v1/tickets/{id}/attachments returns signed upload URL', async () => {
  const mock = mockDb();
  const store = new MemoryObjectStore();
  const app = createApp({
    ping: async () => undefined,
    integrations: { db: mock.db },
    storage: store,
  });

  const res = await app.request(
    'http://localhost/api/v1/tickets/tkt_att000000000000000000000001/attachments',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${rawKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'att-1',
      },
      body: JSON.stringify({
        filename: 'faktura.pdf',
        mime_type: 'application/pdf',
        size_bytes: 2048,
      }),
    },
  );
  assert.equal(res.status, 201);
  const body = (await res.json()) as {
    attachment_id: string;
    upload_url: string;
    expires_at: string;
  };
  assert.match(body.attachment_id, /^att_/);
  assert.match(body.upload_url, /storage\.test\/upload/);
  assert.ok(Date.parse(body.expires_at) > Date.now());
  assert.equal(mock.attachments.length, 1);
  assert.equal(store.uploads.size, 1);
});

test('MSG-05: rejected MIME returns 422', async () => {
  const mock = mockDb();
  const app = createApp({
    ping: async () => undefined,
    integrations: { db: mock.db },
    storage: new MemoryObjectStore(),
  });
  const res = await app.request(
    'http://localhost/api/v1/tickets/tkt_att000000000000000000000001/attachments',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${rawKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'att-bad-mime',
      },
      body: JSON.stringify({
        filename: 'evil.exe',
        mime_type: 'application/x-msdownload',
        size_bytes: 10,
      }),
    },
  );
  assert.equal(res.status, 422);
});

test('F4-05: attachment upload without storage returns 503', async () => {
  const mock = mockDb();
  const app = createApp({
    ping: async () => undefined,
    integrations: { db: mock.db },
  });
  const res = await app.request(
    'http://localhost/api/v1/tickets/tkt_att000000000000000000000001/attachments',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${rawKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'att-no-store',
      },
      body: JSON.stringify({
        filename: 'a.pdf',
        mime_type: 'application/pdf',
        size_bytes: 10,
      }),
    },
  );
  assert.equal(res.status, 503);
});
