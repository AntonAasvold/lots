import { createHash, timingSafeEqual } from 'node:crypto';
import type { SqlClient } from './sql.ts';

export const API_KEY_SCOPES = [
  'tickets:write',
  'tickets:read',
  'tickets:internal',
  'customer',
] as const;

export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

export type ApiClient = {
  id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  default_group_id: string | null;
  active: boolean;
  last_used_at: string | null;
};

export type ParsedApiKey = {
  /** Full key string without Bearer prefix, e.g. tk_live_seed_…. */
  raw: string;
  prefix: string;
  secret: string;
};

const KEY_RE = /^tk_live_([A-Za-z0-9]+)_(.+)$/;

export function hashApiKey(rawKey: string): string {
  return createHash('sha256').update(rawKey, 'utf8').digest('hex');
}

/** Parse `tk_live_<prefix>_<secret>` (NFR-04). */
export function parseApiKey(raw: string): ParsedApiKey | null {
  const trimmed = raw.trim();
  const m = KEY_RE.exec(trimmed);
  if (!m) return null;
  return { raw: trimmed, prefix: m[1]!, secret: m[2]! };
}

function hashesEqual(aHex: string, bHex: string): boolean {
  try {
    const a = Buffer.from(aHex, 'hex');
    const b = Buffer.from(bHex, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function mapClient(row: Record<string, unknown>): ApiClient {
  const scopes = Array.isArray(row.scopes) ? row.scopes.map(String) : [];
  return {
    id: String(row.id),
    name: String(row.name),
    key_prefix: String(row.key_prefix),
    scopes,
    default_group_id: row.default_group_id == null ? null : String(row.default_group_id),
    active: Boolean(row.active),
    last_used_at: row.last_used_at ? new Date(String(row.last_used_at)).toISOString() : null,
  };
}

export async function findApiClientByKey(
  client: SqlClient,
  rawKey: string,
): Promise<ApiClient | null> {
  const parsed = parseApiKey(rawKey);
  if (!parsed) return null;
  const result = await client.query(
    `select id, name, key_prefix, key_hash, scopes, default_group_id, active, last_used_at
       from integrations.api_clients
      where key_prefix = $1`,
    [parsed.prefix],
  );
  const row = result.rows[0];
  if (!row) return null;
  const expected = String(row.key_hash);
  const actual = hashApiKey(parsed.raw);
  if (!hashesEqual(expected, actual)) return null;
  return mapClient(row);
}

export async function touchApiClientLastUsed(client: SqlClient, id: string): Promise<void> {
  await client.query(
    `update integrations.api_clients set last_used_at = now(), updated_at = now() where id = $1`,
    [id],
  );
}

export function clientHasScope(client: ApiClient, scope: ApiKeyScope | string): boolean {
  return client.scopes.includes(scope);
}
