import type { SqlClient } from './repository.ts';

export type CustomerSummary = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  external_ref: string;
};

export type CustomerDetail = CustomerSummary & {
  metadata: Record<string, unknown>;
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

function mapCustomer(row: Record<string, unknown>): CustomerSummary & {
  created_at: string;
  metadata?: Record<string, unknown>;
} {
  return {
    id: String(row.id),
    name: String(row.name),
    email: row.email == null ? null : String(row.email),
    phone: row.phone == null ? null : String(row.phone),
    external_ref: String(row.external_ref),
    created_at: new Date(String(row.created_at)).toISOString(),
    metadata:
      row.metadata && typeof row.metadata === 'object'
        ? (row.metadata as Record<string, unknown>)
        : {},
  };
}

export async function listCustomers(
  client: SqlClient,
  opts: { q?: string; limit?: number; cursor?: string | null } = {},
): Promise<{ data: CustomerSummary[]; next_cursor: string | null }> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 100);
  const params: unknown[] = [];
  const where: string[] = [];

  if (opts.q?.trim()) {
    params.push(`%${opts.q.trim()}%`);
    where.push(
      `(c.name ilike $${params.length} or coalesce(c.email, '') ilike $${params.length} or c.external_ref ilike $${params.length})`,
    );
  }
  if (opts.cursor) {
    const c = decodeCursor(opts.cursor);
    params.push(c.t, c.id);
    where.push(`(c.created_at, c.id) < ($${params.length - 1}::timestamptz, $${params.length})`);
  }

  params.push(limit + 1);
  const sql = `
    select c.id, c.name, c.email, c.phone, c.external_ref, c.created_at
      from customers.customers c
     ${where.length ? `where ${where.join(' and ')}` : ''}
     order by c.created_at desc, c.id desc
     limit $${params.length}`;

  const { rows } = await client.query(sql, params);
  const page = rows.slice(0, limit).map(mapCustomer);
  const next =
    rows.length > limit
      ? encodeCursor({ created_at: page[page.length - 1]!.created_at, id: page[page.length - 1]!.id })
      : null;

  return {
    data: page.map(({ id, name, email, phone, external_ref }) => ({
      id,
      name,
      email,
      phone,
      external_ref,
    })),
    next_cursor: next,
  };
}

export async function getCustomerById(
  client: SqlClient,
  id: string,
): Promise<CustomerDetail | null> {
  const { rows } = await client.query(
    `select id, name, email, phone, external_ref, metadata, created_at
       from customers.customers
      where id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  const mapped = mapCustomer(row);
  return {
    id: mapped.id,
    name: mapped.name,
    email: mapped.email,
    phone: mapped.phone,
    external_ref: mapped.external_ref,
    metadata: mapped.metadata ?? {},
  };
}

/** Look up several customers at once (e.g. to enrich ticket lists). */
export async function getCustomersByIds(
  client: SqlClient,
  ids: readonly string[],
): Promise<Map<string, CustomerSummary>> {
  const map = new Map<string, CustomerSummary>();
  if (ids.length === 0) return map;
  const { rows } = await client.query(
    `select id, name, email, phone, external_ref, created_at
       from customers.customers
      where id = any($1::text[])`,
    [[...new Set(ids)]],
  );
  for (const row of rows) {
    const mapped = mapCustomer(row);
    map.set(mapped.id, {
      id: mapped.id,
      name: mapped.name,
      email: mapped.email,
      phone: mapped.phone,
      external_ref: mapped.external_ref,
    });
  }
  return map;
}
