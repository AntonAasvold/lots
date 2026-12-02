import type { SqlClient } from './repository.ts';

export type OutboxRow = {
  id: string;
  type: string;
  subject: string;
  data: Record<string, unknown>;
  created_at: string;
};

/**
 * Claim unpublished outbox rows for the relay (F6-02).
 * Caller should markPublished only after webhook_deliveries are created.
 */
export async function claimUnpublishedOutbox(
  client: SqlClient,
  limit = 50,
): Promise<OutboxRow[]> {
  const { rows } = await client.query(
    `select id, type, subject, data, created_at
       from tickets.outbox
      where published_at is null
      order by created_at asc, id asc
      limit $1
      for update skip locked`,
    [Math.min(Math.max(limit, 1), 200)],
  );
  return rows.map((row) => ({
    id: String(row.id),
    type: String(row.type),
    subject: String(row.subject),
    data:
      row.data && typeof row.data === 'object'
        ? (row.data as Record<string, unknown>)
        : {},
    created_at: new Date(String(row.created_at)).toISOString(),
  }));
}

export async function markOutboxPublished(
  client: SqlClient,
  ids: string[],
  at: string = new Date().toISOString(),
): Promise<void> {
  if (ids.length === 0) return;
  await client.query(
    `update tickets.outbox
        set published_at = $2::timestamptz
      where id = any($1::text[])
        and published_at is null`,
    [ids, at],
  );
}
