import { createId } from '@lots/common';
import type { SqlClient } from './repository.ts';

export type NotificationRow = {
  id: string;
  ticket_id: string;
  type: string;
  read_at: string | null;
  created_at: string;
};

type CursorPayload = { t: string; id: string };

function encodeCursor(row: { created_at: string; id: string }): string {
  return Buffer.from(
    JSON.stringify({ t: row.created_at, id: row.id } satisfies CursorPayload),
    'utf8',
  ).toString('base64url');
}

function decodeCursor(cursor: string): CursorPayload {
  return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as CursorPayload;
}

export async function insertNotification(
  client: SqlClient,
  input: { agent_id: string; ticket_id: string; type: string },
): Promise<NotificationRow> {
  const id = createId('ntf');
  const { rows } = await client.query(
    `insert into tickets.notifications (id, agent_id, ticket_id, type)
     values ($1, $2, $3, $4)
     returning id, ticket_id, type, read_at, created_at`,
    [id, input.agent_id, input.ticket_id, input.type],
  );
  const row = rows[0];
  if (!row) throw new Error('notification insert returned no row');

  const notification = {
    id: String(row.id),
    ticket_id: String(row.ticket_id),
    type: String(row.type),
    read_at: row.read_at ? new Date(String(row.read_at)).toISOString() : null,
    created_at: new Date(String(row.created_at)).toISOString(),
  };

  await client.query(`select pg_notify('agent_notification', $1)`, [
    JSON.stringify({
      id: notification.id,
      agent_id: input.agent_id,
      ticket_id: notification.ticket_id,
      type: notification.type,
    }),
  ]);

  return notification;
}

export async function listNotificationsForAgent(
  client: SqlClient,
  agentId: string,
  opts: { unread_only?: boolean; limit?: number; cursor?: string | null } = {},
): Promise<{ data: NotificationRow[]; next_cursor: string | null }> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 100);
  const params: unknown[] = [agentId];
  const where = ['n.agent_id = $1'];

  if (opts.unread_only) {
    where.push('n.read_at is null');
  }
  if (opts.cursor) {
    const c = decodeCursor(opts.cursor);
    params.push(c.t, c.id);
    where.push(`(n.created_at, n.id) < ($${params.length - 1}::timestamptz, $${params.length})`);
  }

  params.push(limit + 1);
  const { rows } = await client.query(
    `select n.id, n.ticket_id, n.type, n.read_at, n.created_at
       from tickets.notifications n
      where ${where.join(' and ')}
      order by n.created_at desc, n.id desc
      limit $${params.length}`,
    params,
  );

  const page = rows.slice(0, limit).map((row) => ({
    id: String(row.id),
    ticket_id: String(row.ticket_id),
    type: String(row.type),
    read_at: row.read_at ? new Date(String(row.read_at)).toISOString() : null,
    created_at: new Date(String(row.created_at)).toISOString(),
  }));
  const next =
    rows.length > limit
      ? encodeCursor({ created_at: page[page.length - 1]!.created_at, id: page[page.length - 1]!.id })
      : null;
  return { data: page, next_cursor: next };
}

export async function markNotificationsRead(
  client: SqlClient,
  agentId: string,
  opts: { ids?: string[]; mark_all_read?: boolean },
): Promise<number> {
  if (opts.mark_all_read) {
    const result = await client.query(
      `update tickets.notifications
          set read_at = now()
        where agent_id = $1 and read_at is null
      returning id`,
      [agentId],
    );
    return result.rows.length;
  }

  const ids = opts.ids ?? [];
  if (ids.length === 0) return 0;

  const result = await client.query(
    `update tickets.notifications
        set read_at = now()
      where agent_id = $1 and id = any($2::text[]) and read_at is null
    returning id`,
    [agentId, ids],
  );
  return result.rows.length;
}
