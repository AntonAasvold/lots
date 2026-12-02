import { createHash } from 'node:crypto';
import type { SqlClient } from './sql.ts';

export function hashRequestBody(body: unknown): string {
  return createHash('sha256').update(JSON.stringify(body ?? null)).digest('hex');
}

export type IdempotencyRecord = {
  request_hash: string;
  status_code: number;
  body: unknown;
};

type StoredResponse = {
  status_code: number;
  body: unknown;
};

function parseStored(response: unknown): StoredResponse | null {
  if (!response || typeof response !== 'object') return null;
  const rec = response as Record<string, unknown>;
  if (typeof rec.status_code !== 'number') return null;
  return { status_code: rec.status_code, body: rec.body };
}

export async function findIdempotency(
  client: SqlClient,
  apiClientId: string,
  key: string,
): Promise<IdempotencyRecord | null> {
  const { rows } = await client.query(
    `select request_hash, response
       from integrations.idempotency_keys
      where api_client_id = $1 and key = $2
        and created_at > now() - interval '24 hours'`,
    [apiClientId, key],
  );
  const row = rows[0];
  if (!row) return null;
  const stored = parseStored(row.response);
  if (!stored) return null;
  return {
    request_hash: String(row.request_hash),
    status_code: stored.status_code,
    body: stored.body,
  };
}

export async function saveIdempotency(
  client: SqlClient,
  apiClientId: string,
  key: string,
  requestHash: string,
  statusCode: number,
  body: unknown,
): Promise<void> {
  const payload: StoredResponse = { status_code: statusCode, body };
  await client.query(
    `insert into integrations.idempotency_keys (api_client_id, key, request_hash, response)
     values ($1, $2, $3, $4::jsonb)
     on conflict (api_client_id, key) do nothing`,
    [apiClientId, key, requestHash, JSON.stringify(payload)],
  );
}

/** Delete integration idempotency rows older than `maxAgeHours` (default 24). */
export async function purgeExpiredIdempotencyKeys(
  client: SqlClient,
  opts: { maxAgeHours?: number; now?: Date } = {},
): Promise<{ deleted: number }> {
  const hours = Math.max(opts.maxAgeHours ?? 24, 1);
  const now = opts.now ?? new Date();
  const cutoff = new Date(now.getTime() - hours * 60 * 60 * 1000);
  const result = await client.query(
    `delete from integrations.idempotency_keys
      where created_at < $1::timestamptz`,
    [cutoff.toISOString()],
  );
  return { deleted: Number(result.rowCount ?? 0) };
}
