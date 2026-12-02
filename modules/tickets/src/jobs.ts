import { transitionTicket } from './status.ts';
import {
  updateTicketWithEventAndOutbox,
  withTransaction,
  type SqlClient,
} from './repository.ts';

export type AutoCloseOptions = {
  /** Days a ticket stays `resolved` before becoming `closed` (TCK-08). */
  days?: number;
  limit?: number;
  now?: Date;
};

type DueResolvedTicket = {
  id: string;
  priority: string;
  group_id: string | null;
  assignee_id: string | null;
  tags: string[];
  first_response_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
};

/**
 * Close tickets that have been `resolved` longer than `days` (default 7).
 * Writes ticket_events + outbox with actor_type `system` (TCK-08).
 */
export async function autoCloseResolvedTicketsOnce(
  client: SqlClient,
  opts: AutoCloseOptions = {},
): Promise<{ closed: number }> {
  const days = Math.max(opts.days ?? 7, 1);
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const now = opts.now ?? new Date();
  const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  return withTransaction(client, async (tx) => {
    const { rows } = await tx.query(
      `select id, priority, group_id, assignee_id, tags,
              first_response_at, resolved_at, closed_at
         from tickets.tickets
        where status = 'resolved'
          and resolved_at is not null
          and resolved_at <= $1::timestamptz
        order by resolved_at asc, id asc
        limit $2
        for update skip locked`,
      [cutoff.toISOString(), limit],
    );

    let closed = 0;
    const at = now.toISOString();
    for (const row of rows) {
      const ticket: DueResolvedTicket = {
        id: String(row.id),
        priority: String(row.priority),
        group_id: row.group_id == null ? null : String(row.group_id),
        assignee_id: row.assignee_id == null ? null : String(row.assignee_id),
        tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
        first_response_at: row.first_response_at
          ? new Date(String(row.first_response_at)).toISOString()
          : null,
        resolved_at: row.resolved_at
          ? new Date(String(row.resolved_at)).toISOString()
          : null,
        closed_at: row.closed_at ? new Date(String(row.closed_at)).toISOString() : null,
      };
      const next = transitionTicket(
        {
          status: 'resolved',
          first_response_at: ticket.first_response_at,
          resolved_at: ticket.resolved_at,
          closed_at: ticket.closed_at,
        },
        'closed',
        at,
      );
      await updateTicketWithEventAndOutbox(tx, {
        ticket_id: ticket.id,
        status: next.status,
        priority: ticket.priority,
        group_id: ticket.group_id,
        assignee_id: ticket.assignee_id,
        tags: ticket.tags,
        first_response_at: next.first_response_at,
        resolved_at: next.resolved_at,
        closed_at: next.closed_at,
        actor_type: 'system',
        actor_id: null,
        event_type: 'ticket.closed',
        event_data: {
          status: { from: 'resolved', to: 'closed' },
          reason: 'auto_close_resolved',
          resolved_days: days,
        },
      });
      closed += 1;
    }
    return { closed };
  });
}

/** Delete agent/API idempotency rows older than `maxAgeHours` (default 24). */
export async function purgeExpiredTicketIdempotencyKeys(
  client: SqlClient,
  opts: { maxAgeHours?: number; now?: Date } = {},
): Promise<{ deleted: number }> {
  const hours = Math.max(opts.maxAgeHours ?? 24, 1);
  const now = opts.now ?? new Date();
  const cutoff = new Date(now.getTime() - hours * 60 * 60 * 1000);
  const result = await client.query(
    `delete from tickets.idempotency_keys
      where created_at < $1::timestamptz`,
    [cutoff.toISOString()],
  );
  return { deleted: Number(result.rowCount ?? 0) };
}
