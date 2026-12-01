import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import { createId } from '@lots/common';
import {
  deliverDueWebhooksOnce,
  sendWebhookDelivery,
  verifyWebhookSignature,
  type DueWebhookDelivery,
  type WebhookTransport,
} from '@lots/integrations';

const databaseUrl = process.env.DATABASE_URL;

test('F6-03/INT-04: delivery signs body and retries then marks failed', {
  skip: !databaseUrl,
}, async () => {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const db = { query: (text: string, params?: unknown[]) => pool.query(text, params) };
  const runId = `${Date.now()}`;
  const clientId = `cli_f603${runId.padStart(20, '0').slice(-20)}`;
  const endpointId = createId('whk');
  const deliveryId = createId('whd');
  const eventId = createId('evt');
  const secret = `whsec_f603_${runId}`;
  const keyHash = createHash('sha256').update(`key-${runId}`, 'utf8').digest('hex');
  const payload = {
    specversion: '1.0' as const,
    id: eventId,
    type: 'ticket.created.v1',
    source: '/lots',
    subject: 'tkt_demo',
    time: '2026-12-01T12:00:00.000Z',
    data: { ticket: { id: 'tkt_demo' } },
  };

  const posts: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
  const transport: WebhookTransport = {
    post: async (url, headers, body) => {
      posts.push({ url, headers, body });
      return { status: 500 };
    },
  };

  try {
    await pool.query(
      `insert into integrations.api_clients
         (id, name, key_prefix, key_hash, scopes)
       values ($1, 'Delivery Portal', $2, $3, $4)`,
      [clientId, `f603${runId.slice(-4)}`, keyHash, ['tickets:read']],
    );
    await pool.query(
      `insert into integrations.webhook_endpoints
         (id, api_client_id, url, secret, event_types, active)
       values ($1, $2, 'https://example.com/hooks', $3, $4, true)`,
      [endpointId, clientId, secret, ['ticket.created.v1']],
    );
    await pool.query(
      `insert into integrations.webhook_deliveries
         (id, endpoint_id, event_id, status, attempts, next_attempt_at, payload)
       values ($1, $2, $3, 'pending', 0, now(), $4::jsonb)`,
      [deliveryId, endpointId, eventId, JSON.stringify(payload)],
    );

    const first = await deliverDueWebhooksOnce(db, { transport });
    assert.equal(first.pending, 1);
    assert.equal(posts.length, 1);
    const body = posts[0]!.body;
    const sig = posts[0]!.headers['x-signature'];
    assert.ok(sig);
    assert.equal(verifyWebhookSignature(secret, body, sig), true);
    assert.equal(JSON.parse(body).type, 'ticket.created.v1');

    const after1 = await pool.query(
      `select status, attempts, next_attempt_at, last_response_code, last_error
         from integrations.webhook_deliveries where id = $1`,
      [deliveryId],
    );
    assert.equal(after1.rows[0]?.status, 'pending');
    assert.equal(after1.rows[0]?.attempts, 1);
    assert.equal(after1.rows[0]?.last_response_code, 500);
    assert.ok(after1.rows[0]?.next_attempt_at);

    // Force due again and burn remaining retries (attempts 2..6 → failed).
    for (let i = 0; i < 5; i++) {
      await pool.query(
        `update integrations.webhook_deliveries
            set next_attempt_at = now() - interval '1 second'
          where id = $1`,
        [deliveryId],
      );
      await deliverDueWebhooksOnce(db, { transport });
    }

    const final = await pool.query(
      `select status, attempts, next_attempt_at from integrations.webhook_deliveries where id = $1`,
      [deliveryId],
    );
    assert.equal(final.rows[0]?.status, 'failed');
    assert.equal(final.rows[0]?.attempts, 6);
    assert.equal(final.rows[0]?.next_attempt_at, null);
    assert.equal(posts.length, 6);

    // Success path: send claimed-shaped delivery directly (avoids races with a live worker).
    const okId = createId('whd');
    const okEvent = createId('evt');
    const okPayload = { ...payload, id: okEvent };
    await pool.query(
      `insert into integrations.webhook_deliveries
         (id, endpoint_id, event_id, status, attempts, next_attempt_at, payload)
       values ($1, $2, $3, 'pending', 0, now(), $4::jsonb)`,
      [okId, endpointId, okEvent, JSON.stringify(okPayload)],
    );
    const due: DueWebhookDelivery = {
      id: okId,
      endpoint_id: endpointId,
      event_id: okEvent,
      status: 'pending',
      attempts: 0,
      next_attempt_at: new Date().toISOString(),
      payload: okPayload,
      url: 'https://example.com/hooks',
      secret,
      endpoint_active: true,
    };
    const okTransport: WebhookTransport = {
      post: async (_url, headers, body) => {
        assert.equal(verifyWebhookSignature(secret, body, headers['x-signature']!), true);
        return { status: 204 };
      },
    };
    const result = await sendWebhookDelivery(db, due, { transport: okTransport });
    assert.equal(result, 'delivered');
    const okRow = await pool.query(
      `select status, attempts from integrations.webhook_deliveries where id = $1`,
      [okId],
    );
    assert.equal(okRow.rows[0]?.status, 'delivered');
    assert.equal(okRow.rows[0]?.attempts, 1);

    await pool.query(`delete from integrations.webhook_deliveries where id = any($1::text[])`, [
      [deliveryId, okId],
    ]);
  } finally {
    await pool.query(`delete from integrations.webhook_deliveries where endpoint_id = $1`, [
      endpointId,
    ]);
    await pool.query(`delete from integrations.webhook_endpoints where id = $1`, [endpointId]);
    await pool.query(`delete from integrations.api_clients where id = $1`, [clientId]);
    await pool.end();
  }
});
