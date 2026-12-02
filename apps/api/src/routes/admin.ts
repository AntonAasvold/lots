import { Hono } from 'hono';
import {
  InvalidApiClientError,
  InvalidWebhookError,
  createApiClient,
  createWebhookEndpoint,
  listApiClients,
  listWebhookDeliveries,
  listWebhookEndpoints,
  updateWebhookEndpoint,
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

  app.get('/webhooks', async (c) => {
    const page = await listWebhookEndpoints(db, {
      api_client_id: c.req.query('api_client_id') || undefined,
    });
    return c.json(page);
  });

  app.post('/webhooks', async (c) => {
    const agent = c.get('agent');
    const idemKey = requireIdempotencyKey(c.req.header('Idempotency-Key'));
    if (!idemKey) return problem(c, 400, 'Bad Request', 'Idempotency-Key is required');

    const body = (await c.req.json().catch(() => null)) as {
      api_client_id?: string;
      url?: string;
      event_types?: string[];
      secret?: string;
      active?: boolean;
    } | null;
    if (!body || typeof body.api_client_id !== 'string' || !body.api_client_id.trim()) {
      return problem(c, 422, 'Unprocessable Entity', 'api_client_id is required');
    }
    if (typeof body.url !== 'string' || !body.url.trim()) {
      return problem(c, 422, 'Unprocessable Entity', 'url is required');
    }
    if (!Array.isArray(body.event_types) || body.event_types.length === 0) {
      return problem(c, 422, 'Unprocessable Entity', 'event_types is required');
    }
    if (typeof body.secret !== 'string' || body.secret.length < 16) {
      return problem(c, 422, 'Unprocessable Entity', 'secret must be at least 16 characters');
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
      const created = await createWebhookEndpoint(db, {
        api_client_id: body.api_client_id,
        url: body.url,
        event_types: body.event_types,
        secret: body.secret,
        active: body.active,
      });
      await saveIdempotency(db, scope, idemKey, requestHash, 201, created);
      return c.json(created, 201);
    } catch (err) {
      if (err instanceof InvalidWebhookError) {
        return problem(c, 422, 'Unprocessable Entity', err.message);
      }
      throw err;
    }
  });

  app.patch('/webhooks/:id', async (c) => {
    const body = (await c.req.json().catch(() => null)) as {
      url?: string;
      event_types?: string[];
      secret?: string;
      active?: boolean;
    } | null;
    if (!body || Object.keys(body).length === 0) {
      return problem(c, 422, 'Unprocessable Entity', 'at least one field is required');
    }
    try {
      const updated = await updateWebhookEndpoint(db, c.req.param('id'), body);
      if (!updated) return problem(c, 404, 'Not found');
      return c.json(updated);
    } catch (err) {
      if (err instanceof InvalidWebhookError) {
        return problem(c, 422, 'Unprocessable Entity', err.message);
      }
      throw err;
    }
  });

  app.get('/webhooks/:id/deliveries', async (c) => {
    const statusRaw = c.req.query('status');
    const status =
      statusRaw === 'pending' || statusRaw === 'delivered' || statusRaw === 'failed'
        ? statusRaw
        : undefined;
    const limitRaw = c.req.query('limit');
    const limit = limitRaw ? Number(limitRaw) : undefined;
    try {
      const page = await listWebhookDeliveries(db, c.req.param('id'), {
        status,
        limit: Number.isFinite(limit) ? limit : undefined,
        cursor: c.req.query('cursor') || null,
      });
      return c.json(page);
    } catch (err) {
      if (err instanceof InvalidWebhookError) {
        if ((err as Error & { code?: string }).code === 'not_found') {
          return problem(c, 404, 'Not found');
        }
        return problem(c, 422, 'Unprocessable Entity', err.message);
      }
      throw err;
    }
  });

  return app;
}
