import { createHash } from 'node:crypto';
import type { SqlClient } from '@lots/tickets';

export function hashRequestBody(body: unknown): string {
  return createHash('sha256').update(JSON.stringify(body ?? null)).digest('hex');
}

export type IdempotencyRecord = {
  request_hash: string;
  status_code: number;
  response: unknown;
};

export async function findIdempotency(
  db: SqlClient,
  scope: string,
  key: string,
): Promise<IdempotencyRecord | null> {
  const { rows } = await db.query(
    `select request_hash, status_code, response
       from tickets.idempotency_keys
      where scope = $1 and key = $2
        and created_at > now() - interval '24 hours'`,
    [scope, key],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    request_hash: String(row.request_hash),
    status_code: Number(row.status_code),
    response: row.response,
  };
}

export async function saveIdempotency(
  db: SqlClient,
  scope: string,
  key: string,
  requestHash: string,
  statusCode: number,
  response: unknown,
): Promise<void> {
  await db.query(
    `insert into tickets.idempotency_keys (scope, key, request_hash, status_code, response)
     values ($1, $2, $3, $4, $5::jsonb)
     on conflict (scope, key) do nothing`,
    [scope, key, requestHash, statusCode, JSON.stringify(response)],
  );
}
