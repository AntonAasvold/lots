import { createId } from '@lots/common';
import type { TicketStatus } from './status.ts';

export type QueryResult = { rows: Array<Record<string, unknown>>; rowCount?: number | null };

export type SqlClient = {
  query: (text: string, params?: unknown[]) => Promise<QueryResult>;
};

export type CreateTicketInput = {
  subject: string;
  description?: string;
  customer_id: string;
  source: 'ui' | 'api' | 'portal';
  status?: TicketStatus;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  group_id?: string | null;
  assignee_id?: string | null;
  api_client_id?: string | null;
  external_ref?: string | null;
  created_by?: string | null;
  tags?: string[];
  metadata?: Record<string, unknown>;
  actor_type: 'agent' | 'customer' | 'system' | 'integration';
  actor_id?: string | null;
};

export type CreatedTicket = {
  id: string;
  number: number;
  subject: string;
  status: TicketStatus;
};

export type TicketWriteHooks = {
  /** Override outbox insert to simulate failures in tests (NFR-10). */
  writeOutbox?: (client: SqlClient, row: OutboxRow) => Promise<void>;
};

export type OutboxRow = {
  id: string;
  type: string;
  subject: string;
  data: Record<string, unknown>;
};

async function defaultWriteOutbox(client: SqlClient, row: OutboxRow): Promise<void> {
  await client.query(
    `insert into tickets.outbox (id, type, subject, data)
     values ($1, $2, $3, $4::jsonb)`,
    [row.id, row.type, row.subject, JSON.stringify(row.data)],
  );
}

/**
 * INT-01 / NFR-10: ticket row + ticket_events + outbox in one transaction.
 * Caller supplies a client already inside a transaction (BEGIN).
 */
export async function insertTicketWithEventAndOutbox(
  client: SqlClient,
  input: CreateTicketInput,
  hooks: TicketWriteHooks = {},
): Promise<CreatedTicket> {
  const id = createId('tkt');
  const status = input.status ?? 'new';
  const priority = input.priority ?? 'normal';

  const inserted = await client.query(
    `insert into tickets.tickets
       (id, subject, description, status, priority, group_id, assignee_id,
        customer_id, source, api_client_id, external_ref, created_by, tags, metadata)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb)
     returning id, number, subject, status`,
    [
      id,
      input.subject,
      input.description ?? '',
      status,
      priority,
      input.group_id ?? null,
      input.assignee_id ?? null,
      input.customer_id,
      input.source,
      input.api_client_id ?? null,
      input.external_ref ?? null,
      input.created_by ?? null,
      input.tags ?? [],
      JSON.stringify(input.metadata ?? {}),
    ],
  );

  const row = inserted.rows[0];
  if (!row) throw new Error('ticket insert returned no row');

  await client.query(
    `insert into tickets.ticket_events (ticket_id, type, actor_type, actor_id, data)
     values ($1, 'ticket.created', $2, $3, $4::jsonb)`,
    [
      id,
      input.actor_type,
      input.actor_id ?? null,
      JSON.stringify({
        subject: input.subject,
        status,
        customer_id: input.customer_id,
      }),
    ],
  );

  const outbox: OutboxRow = {
    id: createId('evt'),
    type: 'ticket.created',
    subject: id,
    data: {
      ticket_id: id,
      number: Number(row.number),
      status,
    },
  };
  await (hooks.writeOutbox ?? defaultWriteOutbox)(client, outbox);

  return {
    id: String(row.id),
    number: Number(row.number),
    subject: String(row.subject),
    status: row.status as TicketStatus,
  };
}

export type UpdateTicketInput = {
  ticket_id: string;
  status: TicketStatus;
  priority: string;
  group_id: string | null;
  assignee_id: string | null;
  tags: string[];
  first_response_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  /** When set, replaces the ticket metadata; omitted leaves it untouched. */
  metadata?: Record<string, unknown>;
  actor_type: 'agent' | 'customer' | 'system' | 'integration';
  actor_id?: string | null;
  event_type: string;
  event_data: Record<string, unknown>;
};

export async function updateTicketWithEventAndOutbox(
  client: SqlClient,
  input: UpdateTicketInput,
  hooks: TicketWriteHooks = {},
): Promise<void> {
  await client.query(
    `update tickets.tickets
        set status = $2,
            priority = $3,
            group_id = $4,
            assignee_id = $5,
            tags = $6,
            first_response_at = $7::timestamptz,
            resolved_at = $8::timestamptz,
            closed_at = $9::timestamptz,
            metadata = coalesce($10::jsonb, metadata)
      where id = $1`,
    [
      input.ticket_id,
      input.status,
      input.priority,
      input.group_id,
      input.assignee_id,
      input.tags,
      input.first_response_at,
      input.resolved_at,
      input.closed_at,
      input.metadata === undefined ? null : JSON.stringify(input.metadata),
    ],
  );

  await client.query(
    `insert into tickets.ticket_events (ticket_id, type, actor_type, actor_id, data)
     values ($1, $2, $3, $4, $5::jsonb)`,
    [
      input.ticket_id,
      input.event_type,
      input.actor_type,
      input.actor_id ?? null,
      JSON.stringify(input.event_data),
    ],
  );

  await (hooks.writeOutbox ?? defaultWriteOutbox)(client, {
    id: createId('evt'),
    type: input.event_type,
    subject: input.ticket_id,
    data: { ticket_id: input.ticket_id, ...input.event_data },
  });
}

export type CreateMessageInput = {
  ticket_id: string;
  body: string;
  internal: boolean;
  author_type: 'agent' | 'customer' | 'system' | 'integration';
  author_id?: string | null;
  author_display_name?: string | null;
};

export type CreatedMessage = {
  id: string;
  ticket_id: string;
  body: string;
  internal: boolean;
  author_type: string;
  author_id: string | null;
  author_display_name: string | null;
  created_at: string;
};

export async function insertMessageWithEventAndOutbox(
  client: SqlClient,
  input: CreateMessageInput,
  hooks: TicketWriteHooks = {},
): Promise<CreatedMessage> {
  const id = createId('msg');
  const inserted = await client.query(
    `insert into tickets.messages
       (id, ticket_id, body, internal, author_type, author_id, author_display_name)
     values ($1,$2,$3,$4,$5,$6,$7)
     returning id, ticket_id, body, internal, author_type, author_id, author_display_name, created_at`,
    [
      id,
      input.ticket_id,
      input.body,
      input.internal,
      input.author_type,
      input.author_id ?? null,
      input.author_display_name ?? null,
    ],
  );
  const row = inserted.rows[0];
  if (!row) throw new Error('message insert returned no row');

  await client.query(
    `insert into tickets.ticket_events (ticket_id, type, actor_type, actor_id, data)
     values ($1, 'message.created', $2, $3, $4::jsonb)`,
    [
      input.ticket_id,
      input.author_type,
      input.author_id ?? null,
      JSON.stringify({ message_id: id, internal: input.internal }),
    ],
  );

  await (hooks.writeOutbox ?? defaultWriteOutbox)(client, {
    id: createId('evt'),
    type: 'message.created',
    subject: input.ticket_id,
    data: {
      ticket_id: input.ticket_id,
      message_id: id,
      internal: input.internal,
    },
  });

  return {
    id: String(row.id),
    ticket_id: String(row.ticket_id),
    body: String(row.body),
    internal: Boolean(row.internal),
    author_type: String(row.author_type),
    author_id: row.author_id == null ? null : String(row.author_id),
    author_display_name:
      row.author_display_name == null ? null : String(row.author_display_name),
    created_at: new Date(String(row.created_at)).toISOString(),
  };
}

export type CreateAttachmentInput = {
  /** Optional fixed id (att_…); generated when omitted. */
  id?: string;
  ticket_id: string;
  message_id?: string | null;
  storage_key: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  status?: 'pending' | 'ready';
  uploaded_by_type: 'agent' | 'customer' | 'system' | 'integration';
  actor_id?: string | null;
};

export type CreatedAttachment = {
  id: string;
  ticket_id: string;
  message_id: string | null;
  storage_key: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  status: string;
  created_at: string;
};

/** Persist a pending/ready attachment + ticket_events + outbox (INT-01 / NFR-10). */
export async function insertAttachmentWithEventAndOutbox(
  client: SqlClient,
  input: CreateAttachmentInput,
  hooks: TicketWriteHooks = {},
): Promise<CreatedAttachment> {
  const id = input.id ?? createId('att');
  const status = input.status ?? 'pending';
  const inserted = await client.query(
    `insert into tickets.attachments
       (id, ticket_id, message_id, storage_key, filename, mime_type, size_bytes, status, uploaded_by_type)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     returning id, ticket_id, message_id, storage_key, filename, mime_type, size_bytes, status, created_at`,
    [
      id,
      input.ticket_id,
      input.message_id ?? null,
      input.storage_key,
      input.filename,
      input.mime_type,
      input.size_bytes,
      status,
      input.uploaded_by_type,
    ],
  );
  const row = inserted.rows[0];
  if (!row) throw new Error('attachment insert returned no row');

  await client.query(
    `insert into tickets.ticket_events (ticket_id, type, actor_type, actor_id, data)
     values ($1, 'attachment.created', $2, $3, $4::jsonb)`,
    [
      input.ticket_id,
      input.uploaded_by_type,
      input.actor_id ?? null,
      JSON.stringify({
        attachment_id: id,
        filename: input.filename,
        mime_type: input.mime_type,
        size_bytes: input.size_bytes,
        status,
      }),
    ],
  );

  await (hooks.writeOutbox ?? defaultWriteOutbox)(client, {
    id: createId('evt'),
    type: 'attachment.created',
    subject: input.ticket_id,
    data: {
      ticket_id: input.ticket_id,
      attachment_id: id,
      status,
    },
  });

  return {
    id: String(row.id),
    ticket_id: String(row.ticket_id),
    message_id: row.message_id == null ? null : String(row.message_id),
    storage_key: String(row.storage_key),
    filename: String(row.filename),
    mime_type: String(row.mime_type),
    size_bytes: Number(row.size_bytes),
    status: String(row.status),
    created_at: new Date(String(row.created_at)).toISOString(),
  };
}

/** Mark a pending attachment ready + event + outbox (MSG-05). */
export async function markAttachmentReadyWithEventAndOutbox(
  client: SqlClient,
  input: {
    ticket_id: string;
    attachment_id: string;
    actor_type: 'agent' | 'customer' | 'system' | 'integration';
    actor_id?: string | null;
  },
  hooks: TicketWriteHooks = {},
): Promise<CreatedAttachment | null> {
  const updated = await client.query(
    `update tickets.attachments
        set status = 'ready'
      where id = $1 and ticket_id = $2 and status = 'pending'
      returning id, ticket_id, message_id, storage_key, filename, mime_type, size_bytes, status, created_at`,
    [input.attachment_id, input.ticket_id],
  );
  const row = updated.rows[0];
  if (!row) return null;

  await client.query(
    `insert into tickets.ticket_events (ticket_id, type, actor_type, actor_id, data)
     values ($1, 'attachment.ready', $2, $3, $4::jsonb)`,
    [
      input.ticket_id,
      input.actor_type,
      input.actor_id ?? null,
      JSON.stringify({
        attachment_id: input.attachment_id,
        status: { from: 'pending', to: 'ready' },
      }),
    ],
  );

  await (hooks.writeOutbox ?? defaultWriteOutbox)(client, {
    id: createId('evt'),
    type: 'attachment.ready',
    subject: input.ticket_id,
    data: {
      ticket_id: input.ticket_id,
      attachment_id: input.attachment_id,
      status: 'ready',
    },
  });

  return {
    id: String(row.id),
    ticket_id: String(row.ticket_id),
    message_id: row.message_id == null ? null : String(row.message_id),
    storage_key: String(row.storage_key),
    filename: String(row.filename),
    mime_type: String(row.mime_type),
    size_bytes: Number(row.size_bytes),
    status: String(row.status),
    created_at: new Date(String(row.created_at)).toISOString(),
  };
}

export async function withTransaction<T>(
  client: SqlClient & { query: SqlClient['query'] },
  fn: (tx: SqlClient) => Promise<T>,
): Promise<T> {
  await client.query('begin');
  try {
    const result = await fn(client);
    await client.query('commit');
    return result;
  } catch (err) {
    await client.query('rollback');
    throw err;
  }
}
