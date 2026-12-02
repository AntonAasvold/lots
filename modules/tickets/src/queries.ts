import {
  canReadTicket,
  type AgentActor,
  type CustomerActor,
  type IntegrationActor,
  type TicketAccess,
} from './policy.ts';
import type { SqlClient } from './repository.ts';
import type { TicketStatus } from './status.ts';

export type TicketQueue =
  | 'mine_open'
  | 'unassigned'
  | 'pending_customer'
  | 'all_groups'
  | 'recently_resolved';

export type ListTicketsQuery = {
  queue?: TicketQueue;
  status?: TicketStatus[];
  priority?: Array<'low' | 'normal' | 'high' | 'urgent'>;
  group_id?: string;
  assignee_id?: string;
  tag?: string;
  source?: 'ui' | 'api' | 'portal';
  q?: string;
  sort?: 'updated_at' | 'created_at' | 'priority';
  order?: 'asc' | 'desc';
  limit?: number;
  cursor?: string | null;
};

export type TicketRow = TicketAccess & {
  number: number;
  subject: string;
  status: TicketStatus;
  priority: string;
  source: string;
  tags: string[];
  created_at: string;
  updated_at: string;
  description?: string;
  api_client_id: string | null;
  external_ref: string | null;
  metadata?: Record<string, unknown>;
  first_response_at?: string | null;
  resolved_at?: string | null;
  closed_at?: string | null;
};

type CursorPayload = { t: string; id: string };

function encodeCursor(row: { updated_at: string; created_at: string; id: string }, sort: string): string {
  const t = sort === 'created_at' ? row.created_at : row.updated_at;
  return Buffer.from(JSON.stringify({ t, id: row.id } satisfies CursorPayload), 'utf8').toString(
    'base64url',
  );
}

function decodeCursor(cursor: string): CursorPayload {
  return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as CursorPayload;
}

function mapTicket(row: Record<string, unknown>): TicketRow {
  return {
    id: String(row.id),
    number: Number(row.number),
    subject: String(row.subject),
    status: row.status as TicketStatus,
    priority: String(row.priority),
    group_id: row.group_id == null ? null : String(row.group_id),
    assignee_id: row.assignee_id == null ? null : String(row.assignee_id),
    customer_id: String(row.customer_id),
    api_client_id: row.api_client_id == null ? null : String(row.api_client_id),
    external_ref: row.external_ref == null ? null : String(row.external_ref),
    source: String(row.source),
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    created_at: new Date(String(row.created_at)).toISOString(),
    updated_at: new Date(String(row.updated_at)).toISOString(),
    description: row.description == null ? undefined : String(row.description),
    metadata:
      row.metadata && typeof row.metadata === 'object'
        ? (row.metadata as Record<string, unknown>)
        : undefined,
    first_response_at: row.first_response_at
      ? new Date(String(row.first_response_at)).toISOString()
      : null,
    resolved_at: row.resolved_at ? new Date(String(row.resolved_at)).toISOString() : null,
    closed_at: row.closed_at ? new Date(String(row.closed_at)).toISOString() : null,
  };
}

export async function listTicketsForAgent(
  client: SqlClient,
  agent: AgentActor,
  query: ListTicketsQuery,
): Promise<{ data: TicketRow[]; next_cursor: string | null }> {
  const limit = Math.min(Math.max(query.limit ?? 50, 1), 100);
  const sort = query.sort ?? 'updated_at';
  const order = query.order ?? 'desc';
  const sortCol = sort === 'created_at' ? 't.created_at' : sort === 'priority' ? 't.priority' : 't.updated_at';

  const params: unknown[] = [];
  const where: string[] = [];

  if (agent.role !== 'admin') {
    params.push(agent.id);
    const assigneeParam = params.length;
    params.push(agent.group_ids);
    const groupsParam = params.length;
    where.push(
      `(t.assignee_id = $${assigneeParam} or t.group_id = any($${groupsParam}::text[]))`,
    );
  }

  switch (query.queue) {
    case 'mine_open':
      params.push(agent.id);
      where.push(`t.assignee_id = $${params.length}`);
      where.push(`t.status not in ('resolved', 'closed')`);
      break;
    case 'unassigned':
      where.push(`t.assignee_id is null`);
      where.push(`t.status not in ('resolved', 'closed')`);
      break;
    case 'pending_customer':
      where.push(`t.status = 'pending_customer'`);
      break;
    case 'recently_resolved':
      where.push(`t.status in ('resolved', 'closed')`);
      break;
    case 'all_groups':
    default:
      break;
  }

  if (query.status?.length) {
    params.push(query.status);
    where.push(`t.status = any($${params.length}::tickets.ticket_status[])`);
  }
  if (query.priority?.length) {
    params.push(query.priority);
    where.push(`t.priority = any($${params.length}::tickets.ticket_priority[])`);
  }
  if (query.group_id) {
    params.push(query.group_id);
    where.push(`t.group_id = $${params.length}`);
  }
  if (query.assignee_id) {
    params.push(query.assignee_id);
    where.push(`t.assignee_id = $${params.length}`);
  }
  if (query.tag) {
    params.push(query.tag);
    where.push(`$${params.length} = any(t.tags)`);
  }
  if (query.source) {
    params.push(query.source);
    where.push(`t.source = $${params.length}`);
  }
  if (query.q) {
    params.push(query.q);
    where.push(
      `(t.search @@ plainto_tsquery('swedish', $${params.length}) or t.number::text = $${params.length} or t.subject ilike '%' || $${params.length} || '%')`,
    );
  }

  if (query.cursor) {
    const c = decodeCursor(query.cursor);
    params.push(c.t, c.id);
    if (order === 'desc') {
      where.push(`(${sortCol}, t.id) < ($${params.length - 1}::timestamptz, $${params.length})`);
    } else {
      where.push(`(${sortCol}, t.id) > ($${params.length - 1}::timestamptz, $${params.length})`);
    }
  }

  params.push(limit + 1);
  const sql = `
    select t.*
      from tickets.tickets t
     ${where.length ? `where ${where.join(' and ')}` : ''}
     order by ${sortCol} ${order}, t.id ${order}
     limit $${params.length}`;

  const { rows } = await client.query(sql, params);
  const page = rows.slice(0, limit).map(mapTicket);
  const visible = page.filter((t) => canReadTicket(agent, t));
  const next =
    rows.length > limit
      ? encodeCursor(
          {
            id: page[page.length - 1]!.id,
            updated_at: page[page.length - 1]!.updated_at,
            created_at: page[page.length - 1]!.created_at,
          },
          sort,
        )
      : null;

  return { data: visible, next_cursor: next };
}

export async function getTicketByNumber(
  client: SqlClient,
  agent: AgentActor,
  number: number,
): Promise<TicketRow | null> {
  const { rows } = await client.query(`select * from tickets.tickets where number = $1`, [number]);
  const row = rows[0];
  if (!row) return null;
  const ticket = mapTicket(row);
  if (!canReadTicket(agent, ticket)) return null;
  return ticket;
}

export async function getTicketById(
  client: SqlClient,
  agent: AgentActor,
  id: string,
): Promise<TicketRow | null> {
  const { rows } = await client.query(`select * from tickets.tickets where id = $1`, [id]);
  const row = rows[0];
  if (!row) return null;
  const ticket = mapTicket(row);
  if (!canReadTicket(agent, ticket)) return null;
  return ticket;
}

export async function listTicketsForCustomer(
  client: SqlClient,
  agent: AgentActor,
  customerId: string,
): Promise<TicketRow[]> {
  const { rows } = await client.query(
    `select * from tickets.tickets
      where customer_id = $1
      order by updated_at desc, id desc
      limit 100`,
    [customerId],
  );
  return rows.map(mapTicket).filter((t) => canReadTicket(agent, t));
}

export async function listMessagesForTicket(client: SqlClient, ticketId: string) {
  const { rows } = await client.query(
    `select id, ticket_id, body, internal, author_type, author_id, author_display_name, created_at
       from tickets.messages
      where ticket_id = $1
      order by created_at asc`,
    [ticketId],
  );
  return rows.map((row) => ({
    id: String(row.id),
    ticket_id: String(row.ticket_id),
    body: String(row.body),
    internal: Boolean(row.internal),
    author_type: String(row.author_type),
    author_id: row.author_id == null ? null : String(row.author_id),
    author_display_name: row.author_display_name == null ? null : String(row.author_display_name),
    created_at: new Date(String(row.created_at)).toISOString(),
  }));
}

export type AttachmentRow = {
  id: string;
  ticket_id: string;
  message_id: string | null;
  storage_key: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  status: string;
  download_url: string | null;
  created_at: string;
};

function mapAttachment(row: Record<string, unknown>): AttachmentRow {
  return {
    id: String(row.id),
    ticket_id: String(row.ticket_id),
    message_id: row.message_id == null ? null : String(row.message_id),
    storage_key: String(row.storage_key),
    filename: String(row.filename),
    mime_type: String(row.mime_type),
    size_bytes: Number(row.size_bytes),
    status: String(row.status),
    download_url: null,
    created_at: new Date(String(row.created_at)).toISOString(),
  };
}

export async function listAttachmentsForTicket(
  client: SqlClient,
  ticketId: string,
): Promise<AttachmentRow[]> {
  const { rows } = await client.query(
    `select id, ticket_id, message_id, storage_key, filename, mime_type, size_bytes, status, created_at
       from tickets.attachments
      where ticket_id = $1
      order by created_at asc`,
    [ticketId],
  );
  return rows.map(mapAttachment);
}

export async function getAttachmentForTicket(
  client: SqlClient,
  ticketId: string,
  attachmentId: string,
): Promise<AttachmentRow | null> {
  const { rows } = await client.query(
    `select id, ticket_id, message_id, storage_key, filename, mime_type, size_bytes, status, created_at
       from tickets.attachments
      where ticket_id = $1 and id = $2`,
    [ticketId, attachmentId],
  );
  const row = rows[0];
  return row ? mapAttachment(row) : null;
}

export async function listEventsForTicket(
  client: SqlClient,
  ticketId: string,
  opts: {
    limit?: number;
    cursor?: string | null;
    /** MSG-02: hide events that reveal internal messages (integrations without tickets:internal). */
    excludeInternal?: boolean;
  } = {},
): Promise<{ data: Array<Record<string, unknown>>; next_cursor: string | null }> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 100);
  const params: unknown[] = [ticketId];
  const where: string[] = ['e.ticket_id = $1'];
  if (opts.cursor) {
    const c = decodeCursorStrict(opts.cursor);
    if (!/^\d+$/.test(c.id)) throw new InvalidCursorError();
    params.push(c.id);
    where.push(`e.id < $${params.length}::bigint`);
  }
  if (opts.excludeInternal) {
    where.push(`not (e.type = 'message.created' and e.data->>'internal' = 'true')`);
  }
  params.push(limit + 1);
  const { rows } = await client.query(
    `select e.id, e.ticket_id, e.type, e.actor_type, e.actor_id, e.data, e.created_at
       from tickets.ticket_events e
      where ${where.join(' and ')}
      order by e.id desc
      limit $${params.length}`,
    params,
  );
  const page = rows.slice(0, limit).map((row) => ({
    id: Number(row.id),
    ticket_id: String(row.ticket_id),
    type: String(row.type),
    actor_type: String(row.actor_type),
    actor_id: row.actor_id == null ? null : String(row.actor_id),
    data: row.data,
    created_at: new Date(String(row.created_at)).toISOString(),
  }));
  const next =
    rows.length > limit
      ? Buffer.from(
          JSON.stringify({ t: page[page.length - 1]!.created_at, id: String(page[page.length - 1]!.id) }),
          'utf8',
        ).toString('base64url')
      : null;
  return { data: page, next_cursor: next };
}

/** Raised for malformed pagination cursors (mapped to 422 by routes). */
export class InvalidCursorError extends Error {
  readonly code = 'invalid_cursor';

  constructor() {
    super('Invalid cursor');
    this.name = 'InvalidCursorError';
  }
}

function decodeCursorStrict(cursor: string): CursorPayload {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof (parsed as CursorPayload).t === 'string' &&
      typeof (parsed as CursorPayload).id === 'string'
    ) {
      return parsed as CursorPayload;
    }
  } catch {
    /* fall through */
  }
  throw new InvalidCursorError();
}

const PG_TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}(:?\d{2})?)$/;

export type IntegrationListQuery = {
  status?: TicketStatus[];
  external_ref?: string;
  /** ISO-8601; only tickets with updated_at >= value. */
  updated_since?: string;
  limit?: number;
  cursor?: string | null;
};

/**
 * INT-05: tickets owned by the integration's API client, newest update first.
 * Filters explicitly on api_client_id; policy is applied as a second guard.
 */
export async function listTicketsForIntegration(
  client: SqlClient,
  actor: IntegrationActor,
  query: IntegrationListQuery,
): Promise<{ data: TicketRow[]; next_cursor: string | null }> {
  const limit = Math.min(Math.max(query.limit ?? 50, 1), 100);
  const params: unknown[] = [actor.api_client_id];
  const where: string[] = ['t.api_client_id = $1'];

  if (query.status?.length) {
    params.push(query.status);
    where.push(`t.status = any($${params.length}::tickets.ticket_status[])`);
  }
  if (query.external_ref) {
    params.push(query.external_ref);
    where.push(`t.external_ref = $${params.length}`);
  }
  if (query.updated_since) {
    params.push(query.updated_since);
    where.push(`t.updated_at >= $${params.length}::timestamptz`);
  }
  if (query.cursor) {
    const c = decodeCursorStrict(query.cursor);
    // Cursor carries Postgres' own microsecond-precision timestamp text.
    if (!PG_TIMESTAMP_RE.test(c.t)) throw new InvalidCursorError();
    params.push(c.t, c.id);
    where.push(`(t.updated_at, t.id) < ($${params.length - 1}::timestamptz, $${params.length}::text)`);
  }

  params.push(limit + 1);
  const { rows } = await client.query(
    `select t.*, t.updated_at::text as updated_at_cursor
       from tickets.tickets t
      where ${where.join(' and ')}
      order by t.updated_at desc, t.id desc
      limit $${params.length}`,
    params,
  );

  const pageRows = rows.slice(0, limit);
  const data = pageRows.map(mapTicket).filter((t) => canReadTicket(actor, t));
  const last = pageRows[pageRows.length - 1];
  const next =
    rows.length > limit && last
      ? Buffer.from(
          JSON.stringify({ t: String(last.updated_at_cursor), id: String(last.id) } satisfies CursorPayload),
          'utf8',
        ).toString('base64url')
      : null;
  return { data, next_cursor: next };
}

/** INT-05 / NFR-02: other clients' tickets are indistinguishable from missing ones. */
export async function getTicketForIntegration(
  client: SqlClient,
  actor: IntegrationActor,
  id: string,
): Promise<TicketRow | null> {
  const { rows } = await client.query(
    `select * from tickets.tickets where id = $1 and api_client_id = $2`,
    [id, actor.api_client_id],
  );
  const row = rows[0];
  if (!row) return null;
  const ticket = mapTicket(row);
  return canReadTicket(actor, ticket) ? ticket : null;
}

/** AUT-01: lookup by the client-owned external_ref, scoped to the client. */
export async function findTicketByExternalRef(
  client: SqlClient,
  apiClientId: string,
  externalRef: string,
): Promise<TicketRow | null> {
  const { rows } = await client.query(
    `select * from tickets.tickets where api_client_id = $1 and external_ref = $2`,
    [apiClientId, externalRef],
  );
  const row = rows[0];
  return row ? mapTicket(row) : null;
}

/** Customer-facing status from `tickets.customer_tickets`. */
export const CUSTOMER_TICKET_STATUSES = [
  'received',
  'in_progress',
  'awaiting_customer',
  'closed',
] as const;

export type CustomerTicketStatus = (typeof CUSTOMER_TICKET_STATUSES)[number];

export type CustomerTicketRow = {
  id: string;
  number: number;
  subject: string;
  description: string;
  status: CustomerTicketStatus;
  priority: string;
  customer_id: string;
  api_client_id: string | null;
  external_ref: string | null;
  source: string;
  created_at: string;
  updated_at: string;
  first_response_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
};

export type CustomerMessageRow = {
  id: string;
  ticket_id: string;
  body: string;
  author_type: string;
  author_display_name: string | null;
  created_at: string;
};

export type CustomerListQuery = {
  status?: CustomerTicketStatus[];
  limit?: number;
  cursor?: string | null;
};

function mapCustomerTicket(row: Record<string, unknown>): CustomerTicketRow {
  return {
    id: String(row.id),
    number: Number(row.number),
    subject: String(row.subject),
    description: row.description == null ? '' : String(row.description),
    status: row.status as CustomerTicketStatus,
    priority: String(row.priority),
    customer_id: String(row.customer_id),
    api_client_id: row.api_client_id == null ? null : String(row.api_client_id),
    external_ref: row.external_ref == null ? null : String(row.external_ref),
    source: String(row.source),
    created_at: new Date(String(row.created_at)).toISOString(),
    updated_at: new Date(String(row.updated_at)).toISOString(),
    first_response_at: row.first_response_at
      ? new Date(String(row.first_response_at)).toISOString()
      : null,
    resolved_at: row.resolved_at ? new Date(String(row.resolved_at)).toISOString() : null,
    closed_at: row.closed_at ? new Date(String(row.closed_at)).toISOString() : null,
  };
}

/**
 * MSG-02 / NFR-03: list via `customer_tickets`, scoped to api_client_id + customer_id.
 */
export async function listCustomerTickets(
  client: SqlClient,
  actor: CustomerActor,
  query: CustomerListQuery,
): Promise<{ data: CustomerTicketRow[]; next_cursor: string | null }> {
  const limit = Math.min(Math.max(query.limit ?? 50, 1), 100);
  const params: unknown[] = [actor.api_client_id, actor.customer_id];
  const where: string[] = ['t.api_client_id = $1', 't.customer_id = $2'];

  if (query.status?.length) {
    params.push(query.status);
    where.push(`t.status = any($${params.length}::text[])`);
  }
  if (query.cursor) {
    const c = decodeCursorStrict(query.cursor);
    if (!PG_TIMESTAMP_RE.test(c.t)) throw new InvalidCursorError();
    params.push(c.t, c.id);
    where.push(`(t.updated_at, t.id) < ($${params.length - 1}::timestamptz, $${params.length}::text)`);
  }

  params.push(limit + 1);
  const { rows } = await client.query(
    `select t.*, t.updated_at::text as updated_at_cursor
       from tickets.customer_tickets t
      where ${where.join(' and ')}
      order by t.updated_at desc, t.id desc
      limit $${params.length}`,
    params,
  );

  const pageRows = rows.slice(0, limit);
  const data = pageRows.map(mapCustomerTicket);
  const last = pageRows[pageRows.length - 1];
  const next =
    rows.length > limit && last
      ? Buffer.from(
          JSON.stringify({
            t: String(last.updated_at_cursor),
            id: String(last.id),
          } satisfies CursorPayload),
          'utf8',
        ).toString('base64url')
      : null;
  return { data, next_cursor: next };
}

/** Get one customer-facing ticket; foreign client/customer → null (404). */
export async function getCustomerTicket(
  client: SqlClient,
  actor: CustomerActor,
  id: string,
): Promise<CustomerTicketRow | null> {
  const { rows } = await client.query(
    `select * from tickets.customer_tickets
      where id = $1 and api_client_id = $2 and customer_id = $3`,
    [id, actor.api_client_id, actor.customer_id],
  );
  const row = rows[0];
  return row ? mapCustomerTicket(row) : null;
}

/**
 * Raw ticket for writes (MSG-06 / close), still scoped to client + customer.
 * Policy is a second guard.
 */
export async function getTicketForCustomer(
  client: SqlClient,
  actor: CustomerActor,
  id: string,
): Promise<TicketRow | null> {
  const { rows } = await client.query(
    `select * from tickets.tickets
      where id = $1 and api_client_id = $2 and customer_id = $3`,
    [id, actor.api_client_id, actor.customer_id],
  );
  const row = rows[0];
  if (!row) return null;
  const ticket = mapTicket(row);
  return canReadTicket(actor, ticket) ? ticket : null;
}

/** MSG-02: public messages only via `customer_messages`. */
export async function listCustomerMessages(
  client: SqlClient,
  ticketId: string,
): Promise<CustomerMessageRow[]> {
  const { rows } = await client.query(
    `select id, ticket_id, body, author_type, author_display_name, created_at
       from tickets.customer_messages
      where ticket_id = $1
      order by created_at asc`,
    [ticketId],
  );
  return rows.map((row) => ({
    id: String(row.id),
    ticket_id: String(row.ticket_id),
    body: String(row.body),
    author_type: String(row.author_type),
    author_display_name: row.author_display_name == null ? null : String(row.author_display_name),
    created_at: new Date(String(row.created_at)).toISOString(),
  }));
}
