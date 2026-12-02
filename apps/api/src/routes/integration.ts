import { Hono } from 'hono';
import { getCustomersByIds, upsertCustomerForClient } from '@lots/customers';
import {
  InvalidCursorError,
  InvalidStatusTransitionError,
  applyCustomerReply,
  canReadInternalMessages,
  canUpdateTicket,
  findTicketByExternalRef,
  getTicketForIntegration,
  insertMessageWithEventAndOutbox,
  insertTicketWithEventAndOutbox,
  listAttachmentsForTicket,
  listEventsForTicket,
  listMessagesForTicket,
  listTicketsForIntegration,
  transitionTicket,
  updateTicketWithEventAndOutbox,
  withTransaction,
  type IntegrationActor,
  type TicketRow,
  type TicketStatus,
  type UpdateTicketInput,
} from '@lots/tickets';
import type { SqlClient } from '@lots/integrations';
import { requireScope, type AuthenticatedApiClient } from '../auth/api-key.ts';
import {
  requireIdempotencyKeyMiddleware,
  respondIdempotent,
} from '../auth/integrations-idempotency.ts';
import { problem } from '../problem.ts';

type Variables = {
  requestId: string;
  apiClient: AuthenticatedApiClient;
  idempotencyKey?: string;
};

type Db = SqlClient;

type CreateTicketBody = {
  subject?: string;
  description?: string;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  group_id?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
  external_ref?: string;
  customer?: {
    external_ref?: string;
    name?: string;
    email?: string;
    phone?: string;
  };
};

type PatchTicketBody = {
  status?: TicketStatus;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  tags?: string[];
  metadata?: Record<string, unknown>;
};

type CreateMessageBody = {
  body?: string;
  internal?: boolean;
};

function asIntegrationActor(client: AuthenticatedApiClient): IntegrationActor {
  return {
    type: 'integration',
    api_client_id: client.id,
    scopes: client.scopes,
  };
}

function parseLimit(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function isPgUniqueViolation(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { code?: string }).code === '23505');
}

async function ticketSummary(db: Db, ticket: TicketRow) {
  const customers = await getCustomersByIds(db, [ticket.customer_id]);
  const customer = customers.get(ticket.customer_id);
  return {
    id: ticket.id,
    number: ticket.number,
    subject: ticket.subject,
    status: ticket.status,
    priority: ticket.priority,
    group_id: ticket.group_id,
    customer_id: ticket.customer_id,
    customer_external_ref: customer?.external_ref ?? '',
    customer_name: customer?.name ?? '',
    source: ticket.source,
    external_ref: ticket.external_ref,
    tags: ticket.tags,
    metadata: ticket.metadata ?? {},
    updated_at: ticket.updated_at,
    created_at: ticket.created_at,
  };
}

async function ticketDetail(db: Db, ticket: TicketRow, actor: IntegrationActor) {
  const [summary, messages, attachments] = await Promise.all([
    ticketSummary(db, ticket),
    listMessagesForTicket(db, ticket.id),
    listAttachmentsForTicket(db, ticket.id),
  ]);
  const visibleMessages = canReadInternalMessages(actor)
    ? messages
    : messages.filter((m) => !m.internal);
  return {
    ...summary,
    description: ticket.description ?? '',
    first_response_at: ticket.first_response_at ?? null,
    resolved_at: ticket.resolved_at ?? null,
    closed_at: ticket.closed_at ?? null,
    messages: visibleMessages,
    attachments,
  };
}

/**
 * Authenticated integrations surface (F4-02 whoami, F4-03 idempotency, F4-04 tickets).
 */
export function integrationRoutes(db: Db): Hono<{ Variables: Variables }> {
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

  app.get('/tickets', requireScope('tickets:read'), async (c) => {
    const actor = asIntegrationActor(c.get('apiClient'));
    const statusRaw = c.req.queries('status') ?? [];
    const status = statusRaw.length ? (statusRaw as TicketStatus[]) : undefined;
    try {
      const page = await listTicketsForIntegration(db, actor, {
        status,
        external_ref: c.req.query('external_ref') || undefined,
        updated_since: c.req.query('updated_since') || undefined,
        limit: parseLimit(c.req.query('limit')),
        cursor: c.req.query('cursor') || null,
      });
      const customers = await getCustomersByIds(
        db,
        page.data.map((t) => t.customer_id),
      );
      return c.json({
        data: page.data.map((ticket) => {
          const customer = customers.get(ticket.customer_id);
          return {
            id: ticket.id,
            number: ticket.number,
            subject: ticket.subject,
            status: ticket.status,
            priority: ticket.priority,
            group_id: ticket.group_id,
            customer_id: ticket.customer_id,
            customer_external_ref: customer?.external_ref ?? '',
            customer_name: customer?.name ?? '',
            source: ticket.source,
            external_ref: ticket.external_ref,
            tags: ticket.tags,
            metadata: ticket.metadata ?? {},
            updated_at: ticket.updated_at,
            created_at: ticket.created_at,
          };
        }),
        next_cursor: page.next_cursor,
      });
    } catch (err) {
      if (err instanceof InvalidCursorError) {
        return problem(c, 422, 'Unprocessable Entity', 'Invalid cursor');
      }
      throw err;
    }
  });

  app.post('/tickets', requireScope('tickets:write'), async (c) => {
    const client = c.get('apiClient');
    const actor = asIntegrationActor(client);
    const body = (await c.req.json().catch(() => null)) as CreateTicketBody | null;
    if (!body || typeof body.subject !== 'string' || !body.subject.trim()) {
      return problem(c, 422, 'Unprocessable Entity', 'subject is required');
    }
    if (
      !body.customer ||
      typeof body.customer.external_ref !== 'string' ||
      !body.customer.external_ref.trim()
    ) {
      return problem(c, 422, 'Unprocessable Entity', 'customer.external_ref is required');
    }

    return respondIdempotent(c, {
      db,
      body,
      run: async () => {
        const ticketExternalRef = body.external_ref?.trim() || null;
        if (ticketExternalRef) {
          const existing = await findTicketByExternalRef(db, client.id, ticketExternalRef);
          if (existing) {
            return { status: 200, body: await ticketDetail(db, existing, actor) };
          }
        }

        const groupId = body.group_id ?? client.default_group_id;
        try {
          const created = await withTransaction(db, async (tx) => {
            const customer = await upsertCustomerForClient(tx, {
              api_client_id: client.id,
              external_ref: body.customer!.external_ref!.trim(),
              name: body.customer?.name,
              email: body.customer?.email,
              phone: body.customer?.phone,
            });
            return insertTicketWithEventAndOutbox(tx, {
              subject: body.subject!.trim(),
              description: body.description ?? '',
              customer_id: customer.id,
              source: 'api',
              priority: body.priority ?? 'normal',
              group_id: groupId,
              api_client_id: client.id,
              external_ref: ticketExternalRef,
              tags: body.tags ?? [],
              metadata: body.metadata ?? {},
              actor_type: 'integration',
              actor_id: client.id,
            });
          });

          const ticket = await getTicketForIntegration(db, actor, created.id);
          if (!ticket) throw new Error('created ticket not readable');
          return { status: 201, body: await ticketDetail(db, ticket, actor) };
        } catch (err) {
          if (ticketExternalRef && isPgUniqueViolation(err)) {
            const existing = await findTicketByExternalRef(db, client.id, ticketExternalRef);
            if (existing) {
              return { status: 200, body: await ticketDetail(db, existing, actor) };
            }
          }
          throw err;
        }
      },
    });
  });

  app.get('/tickets/:id', requireScope('tickets:read'), async (c) => {
    const actor = asIntegrationActor(c.get('apiClient'));
    const ticket = await getTicketForIntegration(db, actor, c.req.param('id'));
    if (!ticket) return problem(c, 404, 'Not found');
    return c.json(await ticketDetail(db, ticket, actor));
  });

  app.patch('/tickets/:id', requireScope('tickets:write'), async (c) => {
    const client = c.get('apiClient');
    const actor = asIntegrationActor(client);
    const ticket = await getTicketForIntegration(db, actor, c.req.param('id'));
    if (!ticket) return problem(c, 404, 'Not found');
    if (!canUpdateTicket(actor, ticket)) return problem(c, 404, 'Not found');

    const body = (await c.req.json().catch(() => null)) as PatchTicketBody | null;
    if (!body || Object.keys(body).length === 0) {
      return problem(c, 422, 'Unprocessable Entity', 'at least one field is required');
    }

    let nextState = {
      status: ticket.status,
      first_response_at: ticket.first_response_at ?? null,
      resolved_at: ticket.resolved_at ?? null,
      closed_at: ticket.closed_at ?? null,
    };
    try {
      if (body.status) nextState = transitionTicket(nextState, body.status);
    } catch (err) {
      if (err instanceof InvalidStatusTransitionError) {
        return problem(c, 409, 'Conflict', err.message);
      }
      throw err;
    }

    const nextPriority = body.priority ?? (ticket.priority as PatchTicketBody['priority']);
    const nextTags = body.tags ?? ticket.tags;
    const eventData: Record<string, unknown> = {};
    if (body.status && body.status !== ticket.status) {
      eventData.status = { from: ticket.status, to: body.status };
    }
    if (body.priority && body.priority !== ticket.priority) {
      eventData.priority = { from: ticket.priority, to: body.priority };
    }
    if (body.tags && JSON.stringify(body.tags) !== JSON.stringify(ticket.tags)) {
      eventData.tags = { from: ticket.tags, to: body.tags };
    }
    if (body.metadata !== undefined) {
      eventData.metadata = { from: ticket.metadata ?? {}, to: body.metadata };
    }

    const eventType =
      body.status && body.status !== ticket.status
        ? body.status === 'closed'
          ? 'ticket.closed'
          : 'ticket.status_changed'
        : 'ticket.updated';

    await withTransaction(db, async (tx) => {
      await updateTicketWithEventAndOutbox(tx, {
        ticket_id: ticket.id,
        status: nextState.status,
        priority: nextPriority ?? ticket.priority,
        group_id: ticket.group_id,
        assignee_id: ticket.assignee_id,
        tags: nextTags,
        first_response_at: nextState.first_response_at,
        resolved_at: nextState.resolved_at,
        closed_at: nextState.closed_at,
        metadata: body.metadata,
        actor_type: 'integration',
        actor_id: client.id,
        event_type: eventType,
        event_data: eventData,
      } satisfies UpdateTicketInput);
    });

    const updated = await getTicketForIntegration(db, actor, ticket.id);
    if (!updated) return problem(c, 404, 'Not found');
    return c.json(await ticketDetail(db, updated, actor));
  });

  app.post('/tickets/:id/messages', requireScope('tickets:write'), async (c) => {
    const client = c.get('apiClient');
    const actor = asIntegrationActor(client);
    const ticketId = c.req.param('id');
    const body = (await c.req.json().catch(() => null)) as CreateMessageBody | null;
    if (!body || typeof body.body !== 'string' || !body.body.trim()) {
      return problem(c, 422, 'Unprocessable Entity', 'body is required');
    }
    const internal = Boolean(body.internal);
    if (internal && !canReadInternalMessages(actor)) {
      return problem(c, 403, 'Forbidden', 'Missing scope tickets:internal');
    }

    const ticket = await getTicketForIntegration(db, actor, ticketId);
    if (!ticket || !canUpdateTicket(actor, ticket)) {
      return problem(c, 404, 'Not found');
    }

    return respondIdempotent(c, {
      db,
      body: { ticket_id: ticketId, ...body },
      run: async () => {
        const at = new Date().toISOString();
        let nextState = {
          status: ticket.status,
          first_response_at: ticket.first_response_at ?? null,
          resolved_at: ticket.resolved_at ?? null,
          closed_at: ticket.closed_at ?? null,
        };
        if (!internal) {
          try {
            // Source-system posts behave like customer replies (MSG-06 / TCK-09).
            nextState = applyCustomerReply(nextState, at);
          } catch (err) {
            if (err instanceof InvalidStatusTransitionError) {
              const conflict = new Error(err.message);
              (conflict as Error & { code: string }).code = 'conflict';
              throw conflict;
            }
            throw err;
          }
        }

        const message = await withTransaction(db, async (tx) => {
          const created = await insertMessageWithEventAndOutbox(tx, {
            ticket_id: ticket.id,
            body: body.body!.trim(),
            internal,
            author_type: 'integration',
            author_id: client.id,
            author_display_name: client.name,
          });

          if (nextState.status !== ticket.status) {
            await updateTicketWithEventAndOutbox(tx, {
              ticket_id: ticket.id,
              status: nextState.status,
              priority: ticket.priority,
              group_id: ticket.group_id,
              assignee_id: ticket.assignee_id,
              tags: ticket.tags,
              first_response_at: nextState.first_response_at,
              resolved_at: nextState.resolved_at,
              closed_at: nextState.closed_at,
              actor_type: 'integration',
              actor_id: client.id,
              event_type: 'ticket.status_changed',
              event_data: {
                status: { from: ticket.status, to: nextState.status },
                reason: 'integration_public_message',
              },
            } satisfies UpdateTicketInput);
          }

          return created;
        });

        return { status: 201, body: message };
      },
    }).catch((err: unknown) => {
      if (err instanceof Error && (err as Error & { code?: string }).code === 'conflict') {
        return problem(c, 409, 'Conflict', err.message);
      }
      throw err;
    });
  });

  app.get('/tickets/:id/events', requireScope('tickets:read'), async (c) => {
    const actor = asIntegrationActor(c.get('apiClient'));
    const ticket = await getTicketForIntegration(db, actor, c.req.param('id'));
    if (!ticket) return problem(c, 404, 'Not found');
    try {
      const page = await listEventsForTicket(db, ticket.id, {
        limit: parseLimit(c.req.query('limit')),
        cursor: c.req.query('cursor') || null,
        excludeInternal: !canReadInternalMessages(actor),
      });
      return c.json(page);
    } catch (err) {
      if (err instanceof InvalidCursorError) {
        return problem(c, 422, 'Unprocessable Entity', 'Invalid cursor');
      }
      throw err;
    }
  });

  return app;
}
