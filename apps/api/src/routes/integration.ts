import { Hono } from 'hono';
import type { AuthenticatedApiClient } from '../auth/api-key.ts';
import { requireIdempotencyKeyMiddleware } from '../auth/integrations-idempotency.ts';

type Variables = {
  requestId: string;
  apiClient: AuthenticatedApiClient;
  idempotencyKey?: string;
};

/**
 * Authenticated integrations surface. Ticket endpoints land in F4-04;
 * F4-02 exposes whoami; F4-03 requires Idempotency-Key on all POST.
 */
export function integrationRoutes(): Hono<{ Variables: Variables }> {
  const app = new Hono<{ Variables: Variables }>();

  app.use('*', requireIdempotencyKeyMiddleware());

  app.get('/whoami', (c) => {
    const client = c.get('apiClient');
    return c.json({
      id: client.id,
      name: client.name,
      scopes: client.scopes,
      default_group_id: client.default_group_id,
      active: client.active,
      last_used_at: client.last_used_at,
    });
  });

  return app;
}
