import type { MiddlewareHandler } from 'hono';
import {
  clientHasScope,
  createRateLimiter,
  findApiClientByKey,
  touchApiClientLastUsed,
  type ApiClient,
  type ApiKeyScope,
  type SqlClient,
} from '@lots/integrations';
import { problem } from '../problem.ts';

export type AuthenticatedApiClient = ApiClient;

type Variables = {
  requestId: string;
  apiClient: AuthenticatedApiClient;
};

const defaultLimiter = createRateLimiter({ limit: 60, windowMs: 60_000 });

export function apiKeyAuthMiddleware(opts: {
  db: SqlClient;
  limiter?: ReturnType<typeof createRateLimiter>;
  /** Skip touching last_used_at (unit tests). */
  skipTouch?: boolean;
}): MiddlewareHandler<{ Variables: Variables }> {
  const limiter = opts.limiter ?? defaultLimiter;

  return async (c, next) => {
    const path = c.req.path;
    if (/\/openapi\.(json|yaml)$/.test(path) || /\/common\.yaml$/.test(path) || path === '/openapi.json' || path === '/openapi.yaml') {
      await next();
      return;
    }

    const header = c.req.header('authorization');
    if (!header?.startsWith('Bearer ')) {
      return problem(c, 401, 'Unauthenticated', 'Missing bearer API key');
    }
    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      return problem(c, 401, 'Unauthenticated', 'Missing bearer API key');
    }

    let client: ApiClient | null;
    try {
      client = await findApiClientByKey(opts.db, token);
    } catch {
      return problem(c, 401, 'Unauthenticated', 'Could not resolve API client');
    }
    if (!client) {
      return problem(c, 401, 'Unauthenticated', 'Invalid API key');
    }
    if (!client.active) {
      return problem(c, 401, 'Unauthenticated', 'API client is inactive');
    }

    const limited = limiter.check(client.id);
    if (!limited.ok) {
      const res = problem(c, 429, 'Too Many Requests', 'Rate limit exceeded (60/min)');
      res.headers.set('Retry-After', String(limited.retry_after_sec));
      return res;
    }

    if (!opts.skipTouch) {
      try {
        await touchApiClientLastUsed(opts.db, client.id);
      } catch {
        /* non-fatal */
      }
    }

    c.set('apiClient', client);
    await next();
  };
}

export function requireScope(scope: ApiKeyScope): MiddlewareHandler<{ Variables: Variables }> {
  return async (c, next) => {
    const client = c.get('apiClient');
    if (!clientHasScope(client, scope)) {
      return problem(c, 403, 'Forbidden', `Missing scope ${scope}`);
    }
    await next();
  };
}
