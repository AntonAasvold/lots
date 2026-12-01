import { createId } from '@lots/common';
import type { SqlClient } from './sql.ts';

const KNOWN_EVENT_TYPES = new Set([
  'ticket.created.v1',
  'ticket.updated.v1',
  'ticket.status_changed.v1',
  'ticket.assigned.v1',
  'message.created.v1',
  'ticket.closed.v1',
]);

export type AdminWebhookEndpoint = {
  id: string;
  api_client_id: string;
  url: string;
  event_types: string[];
  active: boolean;
};

export type AdminWebhookDelivery = {
  id: string;
  endpoint_id: string;
  event_id: string;
  status: 'pending' | 'delivered' | 'failed';
  attempts: number;
  next_attempt_at: string | null;
  last_response_code: number | null;
  last_error: string | null;
  created_at: string;
};

export class InvalidWebhookError extends Error {
  readonly code = 'invalid_webhook';
  constructor(message: string) {
    super(message);
    this.name = 'InvalidWebhookError';
  }
}

function mapEndpoint(row: Record<string, unknown>): AdminWebhookEndpoint {
  return {
    id: String(row.id),
    api_client_id: String(row.api_client_id),
    url: String(row.url),
    event_types: Array.isArray(row.event_types) ? row.event_types.map(String) : [],
    active: Boolean(row.active),
  };
}

function assertEventTypes(eventTypes: string[]): void {
  if (eventTypes.length === 0) {
    throw new InvalidWebhookError('event_types is required');
  }
  for (const t of eventTypes) {
    if (!KNOWN_EVENT_TYPES.has(t)) {
      throw new InvalidWebhookError(`unknown event type: ${t}`);
    }
  }
}

function assertUrl(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new InvalidWebhookError('url is invalid');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new InvalidWebhookError('url must be http or https');
  }
}

export async function listWebhookEndpoints(
  client: SqlClient,
  opts: { api_client_id?: string } = {},
): Promise<{ data: AdminWebhookEndpoint[]; next_cursor: null }> {
  const params: unknown[] = [];
  const where: string[] = [];
  if (opts.api_client_id) {
    params.push(opts.api_client_id);
    where.push(`api_client_id = $${params.length}`);
  }
  const { rows } = await client.query(
    `select id, api_client_id, url, event_types, active
       from integrations.webhook_endpoints
      ${where.length ? `where ${where.join(' and ')}` : ''}
      order by created_at desc, id desc`,
    params,
  );
  return { data: rows.map(mapEndpoint), next_cursor: null };
}

export async function getWebhookEndpoint(
  client: SqlClient,
  id: string,
): Promise<AdminWebhookEndpoint | null> {
  const { rows } = await client.query(
    `select id, api_client_id, url, event_types, active
       from integrations.webhook_endpoints where id = $1`,
    [id],
  );
  const row = rows[0];
  return row ? mapEndpoint(row) : null;
}

export async function createWebhookEndpoint(
  client: SqlClient,
  input: {
    api_client_id: string;
    url: string;
    event_types: string[];
    secret: string;
    active?: boolean;
  },
): Promise<AdminWebhookEndpoint> {
  const apiClientId = input.api_client_id.trim();
  const url = input.url.trim();
  const secret = input.secret;
  if (!apiClientId) throw new InvalidWebhookError('api_client_id is required');
  assertUrl(url);
  assertEventTypes(input.event_types);
  if (secret.length < 16) throw new InvalidWebhookError('secret must be at least 16 characters');

  const clientCheck = await client.query(
    `select id from integrations.api_clients where id = $1`,
    [apiClientId],
  );
  if (!clientCheck.rows[0]) throw new InvalidWebhookError('api_client_id not found');

  const id = createId('whk');
  const { rows } = await client.query(
    `insert into integrations.webhook_endpoints
       (id, api_client_id, url, secret, event_types, active)
     values ($1, $2, $3, $4, $5, $6)
     returning id, api_client_id, url, event_types, active`,
    [id, apiClientId, url, secret, input.event_types, input.active ?? true],
  );
  const row = rows[0];
  if (!row) throw new Error('webhook insert returned no row');
  return mapEndpoint(row);
}

export async function updateWebhookEndpoint(
  client: SqlClient,
  id: string,
  patch: {
    url?: string;
    event_types?: string[];
    secret?: string;
    active?: boolean;
  },
): Promise<AdminWebhookEndpoint | null> {
  const existing = await getWebhookEndpoint(client, id);
  if (!existing) return null;

  const url = patch.url !== undefined ? patch.url.trim() : existing.url;
  const eventTypes = patch.event_types ?? existing.event_types;
  const active = patch.active ?? existing.active;
  if (patch.url !== undefined) assertUrl(url);
  if (patch.event_types !== undefined) assertEventTypes(eventTypes);
  if (patch.secret !== undefined && patch.secret.length < 16) {
    throw new InvalidWebhookError('secret must be at least 16 characters');
  }

  const { rows } = await client.query(
    `update integrations.webhook_endpoints
        set url = $2,
            event_types = $3,
            active = $4,
            secret = coalesce($5, secret),
            updated_at = now()
      where id = $1
      returning id, api_client_id, url, event_types, active`,
    [id, url, eventTypes, active, patch.secret ?? null],
  );
  const row = rows[0];
  return row ? mapEndpoint(row) : null;
}

export async function listWebhookDeliveries(
  client: SqlClient,
  endpointId: string,
  opts: { status?: 'pending' | 'delivered' | 'failed'; limit?: number; cursor?: string | null } = {},
): Promise<{ data: AdminWebhookDelivery[]; next_cursor: string | null }> {
  const endpoint = await getWebhookEndpoint(client, endpointId);
  if (!endpoint) {
    const err = new InvalidWebhookError('webhook not found');
    (err as Error & { code: string }).code = 'not_found';
    throw err;
  }

  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 100);
  const params: unknown[] = [endpointId];
  const where: string[] = ['endpoint_id = $1'];
  if (opts.status) {
    params.push(opts.status);
    where.push(`status = $${params.length}`);
  }
  if (opts.cursor) {
    let cursor: { t: string; id: string };
    try {
      cursor = JSON.parse(Buffer.from(opts.cursor, 'base64url').toString('utf8')) as {
        t: string;
        id: string;
      };
    } catch {
      throw new InvalidWebhookError('invalid cursor');
    }
    params.push(cursor.t, cursor.id);
    where.push(`(created_at, id) < ($${params.length - 1}::timestamptz, $${params.length}::text)`);
  }
  params.push(limit + 1);
  const { rows } = await client.query(
    `select id, endpoint_id, event_id, status, attempts, next_attempt_at,
            last_response_code, last_error, created_at,
            created_at::text as created_at_cursor
       from integrations.webhook_deliveries
      where ${where.join(' and ')}
      order by created_at desc, id desc
      limit $${params.length}`,
    params,
  );
  const page = rows.slice(0, limit).map((row) => ({
    id: String(row.id),
    endpoint_id: String(row.endpoint_id),
    event_id: String(row.event_id),
    status: String(row.status) as AdminWebhookDelivery['status'],
    attempts: Number(row.attempts),
    next_attempt_at: row.next_attempt_at
      ? new Date(String(row.next_attempt_at)).toISOString()
      : null,
    last_response_code:
      row.last_response_code == null ? null : Number(row.last_response_code),
    last_error: row.last_error == null ? null : String(row.last_error),
    created_at: new Date(String(row.created_at)).toISOString(),
  }));
  const last = rows[limit - 1];
  const next =
    rows.length > limit && last
      ? Buffer.from(
          JSON.stringify({ t: String(last.created_at_cursor), id: String(last.id) }),
          'utf8',
        ).toString('base64url')
      : null;
  return { data: page, next_cursor: next };
}

export const WEBHOOK_EVENT_TYPES = [...KNOWN_EVENT_TYPES];
