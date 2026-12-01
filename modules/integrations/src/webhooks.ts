import { createHmac, timingSafeEqual } from 'node:crypto';
import { createId } from '@lots/common';
import type { SqlClient } from './sql.ts';

export type WebhookEndpoint = {
  id: string;
  api_client_id: string;
  url: string;
  secret: string;
  event_types: string[];
  active: boolean;
};

export type CloudEvent = {
  specversion: '1.0';
  id: string;
  type: string;
  source: string;
  subject: string;
  time: string;
  data: Record<string, unknown>;
};

export type WebhookDelivery = {
  id: string;
  endpoint_id: string;
  event_id: string;
  status: 'pending' | 'delivered' | 'failed';
};

export type DueWebhookDelivery = WebhookDelivery & {
  attempts: number;
  next_attempt_at: string | null;
  payload: CloudEvent;
  url: string;
  secret: string;
  endpoint_active: boolean;
};

/** SPEC: retry after 1 min, 5 min, 30 min, 2 h, 12 h, then failed. */
export const WEBHOOK_RETRY_DELAYS_MS = [
  60_000,
  300_000,
  1_800_000,
  7_200_000,
  43_200_000,
] as const;

export const WEBHOOK_REQUEST_TIMEOUT_MS = 15_000;
export const WEBHOOK_CLAIM_LEASE_MS = 60_000;

/**
 * After a failed attempt with `attempts` (post-increment), when to try again.
 * Returns null when the delivery should be marked `failed`.
 */
export function nextWebhookAttemptAt(
  attempts: number,
  now: Date = new Date(),
): Date | null {
  const delay = WEBHOOK_RETRY_DELAYS_MS[attempts - 1];
  if (delay === undefined) return null;
  return new Date(now.getTime() + delay);
}

/** NFR-04 / SPEC: `X-Signature: t=<unix>,v1=<hex HMAC-SHA256(secret, t + "." + body)>`. */
export function signWebhookBody(
  secret: string,
  body: string,
  unixSeconds: number = Math.floor(Date.now() / 1000),
): string {
  const v1 = createHmac('sha256', secret)
    .update(`${unixSeconds}.${body}`)
    .digest('hex');
  return `t=${unixSeconds},v1=${v1}`;
}

/** Receiver-side check (tests / docs). Rejects signatures older than maxAgeSec (default 5 min). */
export function verifyWebhookSignature(
  secret: string,
  body: string,
  header: string,
  opts: { nowSec?: number; maxAgeSec?: number } = {},
): boolean {
  const nowSec = opts.nowSec ?? Math.floor(Date.now() / 1000);
  const maxAgeSec = opts.maxAgeSec ?? 300;
  const parts = Object.fromEntries(
    header.split(',').map((p) => {
      const i = p.indexOf('=');
      return i === -1 ? [p, ''] : [p.slice(0, i), p.slice(i + 1)];
    }),
  );
  const t = Number(parts.t);
  const v1 = parts.v1;
  if (!Number.isFinite(t) || typeof v1 !== 'string' || !v1) return false;
  if (Math.abs(nowSec - t) > maxAgeSec) return false;
  const expected = signWebhookBody(secret, body, t);
  const a = Buffer.from(expected);
  const b = Buffer.from(`t=${t},v1=${v1}`);
  // Compare full header form; lengths must match for timingSafeEqual.
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Map internal outbox types (`ticket.created`) to contract types (`ticket.created.v1`). */
export function versionEventType(type: string): string {
  if (type.endsWith('.v1') || /\.v\d+$/.test(type)) return type;
  return `${type}.v1`;
}

export function toCloudEvent(input: {
  id: string;
  type: string;
  subject: string;
  time: string;
  data: Record<string, unknown>;
  source?: string;
}): CloudEvent {
  return {
    specversion: '1.0',
    id: input.id,
    type: versionEventType(input.type),
    source: input.source ?? '/lots',
    subject: input.subject,
    time: input.time,
    data: input.data,
  };
}

export async function listActiveWebhookEndpoints(
  client: SqlClient,
  apiClientId: string,
): Promise<WebhookEndpoint[]> {
  const { rows } = await client.query(
    `select id, api_client_id, url, secret, event_types, active
       from integrations.webhook_endpoints
      where api_client_id = $1 and active = true`,
    [apiClientId],
  );
  return rows.map((row) => ({
    id: String(row.id),
    api_client_id: String(row.api_client_id),
    url: String(row.url),
    secret: String(row.secret),
    event_types: Array.isArray(row.event_types) ? row.event_types.map(String) : [],
    active: Boolean(row.active),
  }));
}

export function endpointAcceptsEvent(endpoint: WebhookEndpoint, eventType: string): boolean {
  if (endpoint.event_types.length === 0) return true;
  return endpoint.event_types.includes(eventType);
}

/**
 * Create pending deliveries for matching endpoints (F6-02).
 * Idempotent on (endpoint_id, event_id).
 */
export async function enqueueWebhookDeliveries(
  client: SqlClient,
  input: {
    apiClientId: string;
    event: CloudEvent;
    /** When false, skip message.created.v1 with internal message for clients without tickets:internal. */
    allowInternalMessages: boolean;
  },
): Promise<WebhookDelivery[]> {
  const eventType = input.event.type;
  if (
    eventType === 'message.created.v1' &&
    input.event.data.message &&
    typeof input.event.data.message === 'object' &&
    (input.event.data.message as { internal?: boolean }).internal === true &&
    !input.allowInternalMessages
  ) {
    return [];
  }

  const endpoints = (await listActiveWebhookEndpoints(client, input.apiClientId)).filter((ep) =>
    endpointAcceptsEvent(ep, eventType),
  );

  const created: WebhookDelivery[] = [];
  for (const endpoint of endpoints) {
    const id = createId('whd');
    const { rows } = await client.query(
      `insert into integrations.webhook_deliveries
         (id, endpoint_id, event_id, status, attempts, next_attempt_at, payload)
       values ($1, $2, $3, 'pending', 0, now(), $4::jsonb)
       on conflict (endpoint_id, event_id) do nothing
       returning id, endpoint_id, event_id, status`,
      [id, endpoint.id, input.event.id, JSON.stringify(input.event)],
    );
    const row = rows[0];
    if (!row) continue;
    created.push({
      id: String(row.id),
      endpoint_id: String(row.endpoint_id),
      event_id: String(row.event_id),
      status: 'pending',
    });
  }
  return created;
}

/**
 * Claim due pending deliveries (F6-03). Bumps `next_attempt_at` as a short lease
 * so concurrent workers do not double-send (`FOR UPDATE SKIP LOCKED`).
 */
export async function claimDueWebhookDeliveries(
  client: SqlClient,
  opts: { limit?: number; now?: Date; leaseMs?: number } = {},
): Promise<DueWebhookDelivery[]> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const now = opts.now ?? new Date();
  const leaseMs = opts.leaseMs ?? WEBHOOK_CLAIM_LEASE_MS;
  const leaseUntil = new Date(now.getTime() + leaseMs);

  const { rows } = await client.query(
    `with due as (
       select d.id
         from integrations.webhook_deliveries d
         join integrations.webhook_endpoints e on e.id = d.endpoint_id
        where d.status = 'pending'
          and d.next_attempt_at is not null
          and d.next_attempt_at <= $1::timestamptz
          and e.active = true
        order by d.next_attempt_at asc, d.id asc
        limit $2
        for update of d skip locked
     )
     update integrations.webhook_deliveries d
        set next_attempt_at = $3::timestamptz,
            updated_at = now()
       from due
      where d.id = due.id
      returning d.id, d.endpoint_id, d.event_id, d.status, d.attempts, d.next_attempt_at, d.payload`,
    [now.toISOString(), limit, leaseUntil.toISOString()],
  );

  if (rows.length === 0) return [];

  const endpointIds = [...new Set(rows.map((r) => String(r.endpoint_id)))];
  const endpoints = await client.query(
    `select id, url, secret, active
       from integrations.webhook_endpoints
      where id = any($1::text[])`,
    [endpointIds],
  );
  const byId = new Map(
    endpoints.rows.map((r) => [
      String(r.id),
      {
        url: String(r.url),
        secret: String(r.secret),
        active: Boolean(r.active),
      },
    ]),
  );

  return rows.flatMap((row) => {
    const ep = byId.get(String(row.endpoint_id));
    if (!ep) return [];
    return [
      {
        id: String(row.id),
        endpoint_id: String(row.endpoint_id),
        event_id: String(row.event_id),
        status: 'pending' as const,
        attempts: Number(row.attempts),
        next_attempt_at: row.next_attempt_at
          ? new Date(String(row.next_attempt_at)).toISOString()
          : null,
        payload: row.payload as CloudEvent,
        url: ep.url,
        secret: ep.secret,
        endpoint_active: ep.active,
      },
    ];
  });
}

export async function recordWebhookAttempt(
  client: SqlClient,
  input: {
    id: string;
    attempts: number;
    status: 'pending' | 'delivered' | 'failed';
    next_attempt_at: Date | null;
    last_response_code: number | null;
    last_error: string | null;
  },
): Promise<void> {
  await client.query(
    `update integrations.webhook_deliveries
        set attempts = $2,
            status = $3,
            next_attempt_at = $4::timestamptz,
            last_response_code = $5,
            last_error = $6,
            updated_at = now()
      where id = $1`,
    [
      input.id,
      input.attempts,
      input.status,
      input.next_attempt_at ? input.next_attempt_at.toISOString() : null,
      input.last_response_code,
      input.last_error,
    ],
  );
}

export type WebhookTransport = {
  post: (
    url: string,
    headers: Record<string, string>,
    body: string,
  ) => Promise<{ status: number }>;
};

async function defaultTransport(
  url: string,
  headers: Record<string, string>,
  body: string,
): Promise<{ status: number }> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported webhook URL protocol: ${parsed.protocol}`);
  }
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body,
    signal: AbortSignal.timeout(WEBHOOK_REQUEST_TIMEOUT_MS),
  });
  return { status: res.status };
}

/**
 * Send one claimed delivery with HMAC signature; update attempts/status (F6-03, INT-04).
 */
export async function sendWebhookDelivery(
  client: SqlClient,
  delivery: DueWebhookDelivery,
  opts: { transport?: WebhookTransport; now?: Date } = {},
): Promise<'delivered' | 'failed' | 'pending'> {
  const now = opts.now ?? new Date();
  const transport = opts.transport ?? { post: defaultTransport };
  const body = JSON.stringify(delivery.payload);
  const unix = Math.floor(now.getTime() / 1000);
  const signature = signWebhookBody(delivery.secret, body, unix);
  const attempts = delivery.attempts + 1;

  let status: number | undefined;
  let error: string | undefined;
  try {
    status = (
      await transport.post(
        delivery.url,
        {
          'content-type': 'application/json',
          'x-signature': signature,
        },
        body,
      )
    ).status;
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  if (status !== undefined && status >= 200 && status < 300) {
    await recordWebhookAttempt(client, {
      id: delivery.id,
      attempts,
      status: 'delivered',
      next_attempt_at: null,
      last_response_code: status,
      last_error: null,
    });
    return 'delivered';
  }

  const lastError = error ?? `HTTP ${status}`;
  const next = nextWebhookAttemptAt(attempts, now);
  await recordWebhookAttempt(client, {
    id: delivery.id,
    attempts,
    status: next ? 'pending' : 'failed',
    next_attempt_at: next,
    last_response_code: status ?? null,
    last_error: lastError.slice(0, 2000),
  });
  return next ? 'pending' : 'failed';
}

/** Claim and send a batch of due webhook deliveries. */
export async function deliverDueWebhooksOnce(
  client: SqlClient,
  opts: {
    limit?: number;
    transport?: WebhookTransport;
    now?: Date;
  } = {},
): Promise<{ delivered: number; pending: number; failed: number }> {
  const due = await claimDueWebhookDeliveries(client, {
    limit: opts.limit,
    now: opts.now,
  });
  const out = { delivered: 0, pending: 0, failed: 0 };
  for (const delivery of due) {
    const result = await sendWebhookDelivery(client, delivery, {
      transport: opts.transport,
      now: opts.now,
    });
    out[result]++;
  }
  return out;
}
