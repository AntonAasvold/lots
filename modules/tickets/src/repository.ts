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
        customer_id, source, api_client_id, external_ref, created_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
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
