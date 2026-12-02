import type { Context, MiddlewareHandler } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import {
  findIdempotency,
  hashRequestBody,
  saveIdempotency,
  type SqlClient,
} from '@lots/integrations';
import { problem } from '../problem.ts';
import type { AuthenticatedApiClient } from './api-key.ts';

type Variables = {
  requestId: string;
  apiClient: AuthenticatedApiClient;
  idempotencyKey?: string;
};

/** Require Idempotency-Key on POST/PUT (integrations + customer contracts). */
export function requireIdempotencyKeyMiddleware(): MiddlewareHandler<{ Variables: Variables }> {
  return async (c, next) => {
    if (c.req.method === 'POST' || c.req.method === 'PUT') {
      const raw = c.req.header('Idempotency-Key');
      const key = raw?.trim().slice(0, 256);
      if (!key) {
        return problem(c, 400, 'Bad Request', 'Idempotency-Key is required');
      }
      c.set('idempotencyKey', key);
    }
    await next();
  };
}

/**
 * Replay or persist a JSON POST using integrations.idempotency_keys (F4-03).
 * Same key + same body → same response; same key + different body → 409.
 */
export async function respondIdempotent(
  c: Context,
  opts: {
    db: SqlClient;
    body: unknown;
    run: () => Promise<{ status: ContentfulStatusCode; body: unknown }>;
  },
): Promise<Response> {
  const client = c.get('apiClient') as AuthenticatedApiClient | undefined;
  const key = c.get('idempotencyKey') as string | undefined;
  if (!client) {
    return problem(c, 401, 'Unauthenticated', 'Missing API client');
  }
  if (!key) {
    return problem(c, 400, 'Bad Request', 'Idempotency-Key is required');
  }

  const requestHash = hashRequestBody(opts.body);
  const existing = await findIdempotency(opts.db, client.id, key);
  if (existing) {
    if (existing.request_hash !== requestHash) {
      return problem(c, 409, 'Conflict', 'Idempotency-Key reused with a different body');
    }
    return c.json(existing.body, existing.status_code as ContentfulStatusCode);
  }

  const result = await opts.run();
  await saveIdempotency(opts.db, client.id, key, requestHash, result.status, result.body);
  return c.json(result.body, result.status);
}
