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
