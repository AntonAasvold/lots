import { Hono } from 'hono';
import {
  InvalidApiClientError,
  createApiClient,
  listApiClients,
  type SqlClient,
} from '@lots/integrations';
import type { AuthenticatedAgent } from '../auth/oidc.ts';
import { findIdempotency, hashRequestBody, saveIdempotency } from '../idempotency.ts';
import { problem } from '../problem.ts';

type Variables = {
  requestId: string;
  agent: AuthenticatedAgent;
};

type Db = SqlClient;

function requireIdempotencyKey(raw: string | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  return raw.trim().slice(0, 256);
}

/** Admin-only surface under /agent/v1/admin/* (INT-02). */
export function adminRoutes(db: Db): Hono<{ Variables: Variables }> {
  const app = new Hono<{ Variables: Variables }>();

  app.use('*', async (c, next) => {
    const agent = c.get('agent');
    if (agent.role !== 'admin') {
      return problem(c, 403, 'Forbidden', 'Admin role required');
    }
    await next();
  });

  app.get('/api-clients', async (c) => {
    const page = await listApiClients(db);
    return c.json(page);
  });

  app.post('/api-clients', async (c) => {
    const agent = c.get('agent');
    const idemKey = requireIdempotencyKey(c.req.header('Idempotency-Key'));
    if (!idemKey) return problem(c, 400, 'Bad Request', 'Idempotency-Key is required');

    const body = (await c.req.json().catch(() => null)) as {
      name?: string;
      scopes?: string[];
      default_group_id?: string;
    } | null;
    if (!body || typeof body.name !== 'string' || !body.name.trim()) {
      return problem(c, 422, 'Unprocessable Entity', 'name is required');
    }
    if (!Array.isArray(body.scopes) || body.scopes.length === 0) {
      return problem(c, 422, 'Unprocessable Entity', 'scopes is required');
    }

    const scope = `admin:${agent.id}`;
    const requestHash = hashRequestBody(body);
    const existing = await findIdempotency(db, scope, idemKey);
    if (existing) {
      if (existing.request_hash !== requestHash) {
        return problem(c, 409, 'Conflict', 'Idempotency-Key reused with a different body');
      }
      return c.json(existing.response, existing.status_code as 201);
    }

    try {
      const created = await createApiClient(db, {
        name: body.name,
        scopes: body.scopes,
        default_group_id: body.default_group_id ?? null,
      });
      await saveIdempotency(db, scope, idemKey, requestHash, 201, created);
      return c.json(created, 201);
    } catch (err) {
      if (err instanceof InvalidApiClientError) {
        return problem(c, 422, 'Unprocessable Entity', err.message);
      }
      throw err;
    }
  });

  return app;
}
