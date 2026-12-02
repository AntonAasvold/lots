import { randomBytes } from 'node:crypto';
import { createId } from '@lots/common';
import { API_KEY_SCOPES, hashApiKey, type ApiClient, type ApiKeyScope } from './api-keys.ts';
import type { SqlClient } from './sql.ts';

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

export async function listApiClients(
  client: SqlClient,
): Promise<{ data: ApiClient[]; next_cursor: string | null }> {
  const { rows } = await client.query(
    `select id, name, key_prefix, scopes, default_group_id, active, last_used_at
       from integrations.api_clients
      order by created_at desc, id desc`,
  );
  return { data: rows.map(mapClient), next_cursor: null };
}

export type CreateApiClientInput = {
  name: string;
  scopes: string[];
  default_group_id?: string | null;
};

export type CreatedApiClient = ApiClient & {
  /** Full raw key; shown once (INT-02). */
  api_key: string;
};

export class InvalidApiClientError extends Error {
  readonly code = 'invalid_api_client';

  constructor(message: string) {
    super(message);
    this.name = 'InvalidApiClientError';
  }
}

const PREFIX_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

function randomPrefix(length = 8): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += PREFIX_ALPHABET[bytes[i]! % PREFIX_ALPHABET.length];
  }
  return out;
}

function randomSecret(bytes = 24): string {
  return randomBytes(bytes).toString('base64url');
}

function normalizeScopes(scopes: string[]): ApiKeyScope[] {
  const allowed = new Set<string>(API_KEY_SCOPES);
  const unique = [...new Set(scopes.map((s) => s.trim()).filter(Boolean))];
  if (unique.length === 0) {
    throw new InvalidApiClientError('at least one scope is required');
  }
  for (const scope of unique) {
    if (!allowed.has(scope)) {
      throw new InvalidApiClientError(`unknown scope: ${scope}`);
    }
  }
  return unique as ApiKeyScope[];
}

/**
 * INT-02 / NFR-04: create client, return raw key once; store only SHA-256 hash.
 */
export async function createApiClient(
  client: SqlClient,
  input: CreateApiClientInput,
): Promise<CreatedApiClient> {
  const name = input.name.trim();
  if (!name) throw new InvalidApiClientError('name is required');
  const scopes = normalizeScopes(input.scopes);

  for (let attempt = 0; attempt < 5; attempt++) {
    const prefix = randomPrefix();
    const secret = randomSecret();
    const apiKey = `tk_live_${prefix}_${secret}`;
    const id = createId('cli');
    try {
      const { rows } = await client.query(
        `insert into integrations.api_clients
           (id, name, key_prefix, key_hash, scopes, default_group_id, active)
         values ($1, $2, $3, $4, $5::text[], $6, true)
         returning id, name, key_prefix, scopes, default_group_id, active, last_used_at`,
        [
          id,
          name,
          prefix,
          hashApiKey(apiKey),
          scopes,
          input.default_group_id ?? null,
        ],
      );
      const row = rows[0];
      if (!row) throw new Error('api client insert returned no row');
      return { ...mapClient(row), api_key: apiKey };
    } catch (err) {
      const code = err && typeof err === 'object' ? (err as { code?: string }).code : undefined;
      if (code === '23505') continue; // prefix collision
      throw err;
    }
  }
  throw new Error('could not allocate unique API key prefix');
}
