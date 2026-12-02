import { Hono } from 'hono';
import { upsertCustomerForClient, type CustomerRow } from '@lots/customers';
import {
  CUSTOMER_TICKET_STATUSES,
  InvalidCursorError,
  InvalidStatusTransitionError,
  applyCustomerReply,
  getCustomerTicket,
  getTicketForCustomer,
  insertMessageWithEventAndOutbox,
  insertNotification,
  insertTicketWithEventAndOutbox,
  listAttachmentsForTicket,
  listCustomerMessages,
  listCustomerTickets,
  transitionTicket,
  updateTicketWithEventAndOutbox,
  withTransaction,
  type CustomerActor,
  type CustomerTicketStatus,
  type UpdateTicketInput,
} from '@lots/tickets';
import type { SqlClient } from '@lots/integrations';
import type { ObjectStore } from '@lots/storage';
import { requireScope, type AuthenticatedApiClient } from '../auth/api-key.ts';
import {
  requireIdempotencyKeyMiddleware,
  respondIdempotent,
} from '../auth/integrations-idempotency.ts';
import {
  AttachmentValidationError,
  completeAttachmentUpload,
  createAttachmentUpload,
  withSignedDownloadUrls,
} from '../attachments.ts';
import { problem } from '../problem.ts';

type Variables = {
  requestId: string;
  apiClient: AuthenticatedApiClient;
  idempotencyKey?: string;
};

type Db = SqlClient;

type UpdateCustomerBody = {
  name?: string;
  email?: string | null;
  phone?: string | null;
};

type CreateTicketBody = {
  subject?: string;
  description?: string;
  category?: string;
  metadata?: Record<string, unknown>;
};

type CreateMessageBody = {
  body?: string;
};

function asCustomerActor(client: AuthenticatedApiClient, customerId: string): CustomerActor {
  return {
    type: 'customer',
    api_client_id: client.id,
    customer_id: customerId,
  };
}

function parseLimit(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function isCustomerStatus(value: string): value is CustomerTicketStatus {
  return (CUSTOMER_TICKET_STATUSES as readonly string[]).includes(value);
}

function customerProfile(customer: CustomerRow) {
  return {
    id: customer.id,
    external_ref: customer.external_ref,
    name: customer.name,
    email: customer.email,
    phone: customer.phone,
  };
}

function ticketSummary(row: Awaited<ReturnType<typeof getCustomerTicket>>) {
  if (!row) throw new Error('missing customer ticket');
  return {
    id: row.id,
    number: row.number,
    subject: row.subject,
    status: row.status,
    priority: row.priority,
    external_ref: row.external_ref,
    created_at: row.created_at,
    updated_at: row.updated_at,
    first_response_at: row.first_response_at,
    resolved_at: row.resolved_at,
    closed_at: row.closed_at,
  };
}

async function ticketDetail(
  db: Db,
  actor: CustomerActor,
  ticketId: string,
  store?: ObjectStore,
) {
  const ticket = await getCustomerTicket(db, actor, ticketId);
  if (!ticket) return null;
  const [messages, attachmentsRaw] = await Promise.all([
    listCustomerMessages(db, ticket.id),
    listAttachmentsForTicket(db, ticket.id),
  ]);
  const attachments = (await withSignedDownloadUrls(store, attachmentsRaw)).map((row) => ({
    id: row.id,
    ticket_id: row.ticket_id,
    filename: row.filename,
    mime_type: row.mime_type,
    size_bytes: row.size_bytes,
    status: row.status,
    download_url: row.download_url,
    created_at: row.created_at,
  }));
  return {
    ...ticketSummary(ticket),
    description: ticket.description,
    messages: messages.map((m) => ({
      id: m.id,
      ticket_id: m.ticket_id,
      body: m.body,
      author_type: m.author_type,
      author_display_name: m.author_display_name,
      created_at: m.created_at,
    })),
    attachments,
  };
}

/** Ensure customer exists for this client (created on first call). */
async function resolvePortalCustomer(
  db: Db,
  client: AuthenticatedApiClient,
  ref: string,
  patch?: UpdateCustomerBody,
): Promise<CustomerRow> {
  return upsertCustomerForClient(db, {
    api_client_id: client.id,
    external_ref: ref,
    name: patch?.name,
    email: patch?.email,
    phone: patch?.phone,
  });
}

/**
 * Customer portal surface (`/customer/v1`). Reads only via customer views (MSG-02).
 */
export function customerRoutes(
  db: Db,
  opts: { storage?: ObjectStore } = {},
): Hono<{ Variables: Variables }> {
  const app = new Hono<{ Variables: Variables }>();
  const storage = opts.storage;

  app.use('*', requireIdempotencyKeyMiddleware());
  app.use('*', requireScope('customer'));

  app.put('/customers/:ref', async (c) => {
    const client = c.get('apiClient');
    const ref = c.req.param('ref').trim();
    if (!ref) return problem(c, 422, 'Unprocessable Entity', 'ref is required');

    const body = (await c.req.json().catch(() => null)) as UpdateCustomerBody | null;
    if (!body || typeof body.name !== 'string' || !body.name.trim()) {
      return problem(c, 422, 'Unprocessable Entity', 'name is required');
    }

    return respondIdempotent(c, {
      db,
      body: { ref, ...body },
      run: async () => {
        const customer = await resolvePortalCustomer(db, client, ref, {
          name: body.name!.trim(),
          email: body.email,
          phone: body.phone,
        });
        return { status: 200, body: customerProfile(customer) };
      },
    });
  });

  app.get('/customers/:ref/tickets', async (c) => {
    const client = c.get('apiClient');
    const ref = c.req.param('ref').trim();
    if (!ref) return problem(c, 422, 'Unprocessable Entity', 'ref is required');

    const customer = await resolvePortalCustomer(db, client, ref);
    const actor = asCustomerActor(client, customer.id);
    const statusRaw = c.req.queries('status') ?? [];
    const status = statusRaw.filter(isCustomerStatus);
    if (statusRaw.length && status.length !== statusRaw.length) {
      return problem(c, 422, 'Unprocessable Entity', 'invalid status filter');
    }

    try {
      const page = await listCustomerTickets(db, actor, {
        status: status.length ? status : undefined,
        limit: parseLimit(c.req.query('limit')),
        cursor: c.req.query('cursor') || null,
      });
      return c.json({
        data: page.data.map((t) => ticketSummary(t)),
        next_cursor: page.next_cursor,
      });
    } catch (err) {
      if (err instanceof InvalidCursorError) {
        return problem(c, 422, 'Unprocessable Entity', 'Invalid cursor');
      }
      throw err;
    }
  });

  app.post('/customers/:ref/tickets', async (c) => {
    const client = c.get('apiClient');
    const ref = c.req.param('ref').trim();
    if (!ref) return problem(c, 422, 'Unprocessable Entity', 'ref is required');

    const body = (await c.req.json().catch(() => null)) as CreateTicketBody | null;
    if (!body || typeof body.subject !== 'string' || !body.subject.trim()) {
      return problem(c, 422, 'Unprocessable Entity', 'subject is required');
    }

    return respondIdempotent(c, {
      db,
      body: { ref, ...body },
      run: async () => {
        const createdId = await withTransaction(db, async (tx) => {
          const customer = await resolvePortalCustomer(tx, client, ref);
          const metadata = { ...(body.metadata ?? {}) };
          if (body.category?.trim()) {
            metadata.category = body.category.trim();
          }
          const ticket = await insertTicketWithEventAndOutbox(tx, {
            subject: body.subject!.trim(),
            description: body.description ?? '',
            customer_id: customer.id,
            source: 'portal',
            group_id: client.default_group_id,
            api_client_id: client.id,
            tags: body.category?.trim() ? [body.category.trim()] : [],
            metadata,
            actor_type: 'customer',
            actor_id: customer.id,
          });
          return ticket.id;
        });

        const customer = await resolvePortalCustomer(db, client, ref);
        const actor = asCustomerActor(client, customer.id);
        const detail = await ticketDetail(db, actor, createdId, storage);
        if (!detail) throw new Error('created ticket not readable');
        return { status: 201, body: detail };
      },
    });
  });

  app.get('/customers/:ref/tickets/:id', async (c) => {
    const client = c.get('apiClient');
    const ref = c.req.param('ref').trim();
    const customer = await resolvePortalCustomer(db, client, ref);
    const actor = asCustomerActor(client, customer.id);
    const detail = await ticketDetail(db, actor, c.req.param('id'), storage);
    if (!detail) return problem(c, 404, 'Not found');
    return c.json(detail);
  });

  app.post('/customers/:ref/tickets/:id/messages', async (c) => {
    const client = c.get('apiClient');
    const ref = c.req.param('ref').trim();
    const ticketId = c.req.param('id');
    const body = (await c.req.json().catch(() => null)) as CreateMessageBody | null;
    if (!body || typeof body.body !== 'string' || !body.body.trim()) {
      return problem(c, 422, 'Unprocessable Entity', 'body is required');
    }

    const customer = await resolvePortalCustomer(db, client, ref);
    const actor = asCustomerActor(client, customer.id);
    const ticket = await getTicketForCustomer(db, actor, ticketId);
    if (!ticket) return problem(c, 404, 'Not found');

    return respondIdempotent(c, {
      db,
      body: { ref, ticket_id: ticketId, ...body },
      run: async () => {
        const at = new Date().toISOString();
        let nextState = {
          status: ticket.status,
          first_response_at: ticket.first_response_at ?? null,
          resolved_at: ticket.resolved_at ?? null,
          closed_at: ticket.closed_at ?? null,
        };
        try {
          nextState = applyCustomerReply(nextState, at);
        } catch (err) {
          if (err instanceof InvalidStatusTransitionError) {
            const conflict = new Error(err.message);
            (conflict as Error & { code: string }).code = 'conflict';
            throw conflict;
          }
          throw err;
        }

        const message = await withTransaction(db, async (tx) => {
          const created = await insertMessageWithEventAndOutbox(tx, {
            ticket_id: ticket.id,
            body: body.body!.trim(),
            internal: false,
            author_type: 'customer',
            author_id: customer.id,
            author_display_name: customer.name,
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
              actor_type: 'customer',
              actor_id: customer.id,
              event_type: 'ticket.status_changed',
              event_data: {
                status: { from: ticket.status, to: nextState.status },
                reason: 'customer_reply',
              },
            } satisfies UpdateTicketInput);
          }

          // MSG-06 / WRK-06: notify assignee when a customer reply reopens pending_customer.
          if (
            ticket.status === 'pending_customer' &&
            nextState.status === 'open' &&
            ticket.assignee_id
          ) {
            await insertNotification(tx, {
              agent_id: ticket.assignee_id,
              ticket_id: ticket.id,
              type: 'customer.reply',
            });
          }

          return created;
        });

        return {
          status: 201,
          body: {
            id: message.id,
            ticket_id: message.ticket_id,
            body: message.body,
            author_type: message.author_type,
            author_display_name: message.author_display_name,
            created_at: message.created_at,
          },
        };
      },
    }).catch((err: unknown) => {
      if (err instanceof Error && (err as Error & { code?: string }).code === 'conflict') {
        return problem(c, 409, 'Conflict', err.message);
      }
      throw err;
    });
  });

  app.post('/customers/:ref/tickets/:id/attachments', async (c) => {
    const client = c.get('apiClient');
    const ref = c.req.param('ref').trim();
    const ticketId = c.req.param('id');
    if (!storage) {
      return problem(c, 503, 'Service Unavailable', 'Object storage is not configured');
    }

    const customer = await resolvePortalCustomer(db, client, ref);
    const actor = asCustomerActor(client, customer.id);
    const ticket = await getTicketForCustomer(db, actor, ticketId);
    if (!ticket) return problem(c, 404, 'Not found');

    const body = (await c.req.json().catch(() => null)) as {
      filename?: string;
      mime_type?: string;
      size_bytes?: number;
    } | null;
    if (!body) return problem(c, 422, 'Unprocessable Entity', 'body is required');

    return respondIdempotent(c, {
      db,
      body: { ref, ticket_id: ticketId, ...body },
      run: async () => {
        try {
          const upload = await createAttachmentUpload({
            db,
            store: storage,
            ticketId: ticket.id,
            body,
            uploadedByType: 'customer',
            actorId: customer.id,
          });
          return { status: 201, body: upload };
        } catch (err) {
          if (err instanceof AttachmentValidationError) {
            const coded = new Error(err.message);
            (coded as Error & { code: string }).code = err.message.startsWith('File too large')
              ? 'payload_too_large'
              : 'validation';
            throw coded;
          }
          throw err;
        }
      },
    }).catch((err: unknown) => {
      if (err instanceof Error && (err as Error & { code?: string }).code === 'payload_too_large') {
        return problem(c, 413, 'Payload Too Large', err.message);
      }
      if (err instanceof Error && (err as Error & { code?: string }).code === 'validation') {
        return problem(c, 422, 'Unprocessable Entity', err.message);
      }
      throw err;
    });
  });

  app.post('/customers/:ref/tickets/:id/attachments/:attachment_id/complete', async (c) => {
    const client = c.get('apiClient');
    const ref = c.req.param('ref').trim();
    const ticketId = c.req.param('id');
    const attachmentId = c.req.param('attachment_id');

    const customer = await resolvePortalCustomer(db, client, ref);
    const actor = asCustomerActor(client, customer.id);
    const ticket = await getTicketForCustomer(db, actor, ticketId);
    if (!ticket) return problem(c, 404, 'Not found');

    return respondIdempotent(c, {
      db,
      body: { ref, ticket_id: ticketId, attachment_id: attachmentId, complete: true },
      run: async () => {
        const completed = await completeAttachmentUpload({
          db,
          ticketId: ticket.id,
          attachmentId,
          actorType: 'customer',
          actorId: customer.id,
          store: storage,
        });
        if (!completed) {
          const err = new Error('Not found');
          (err as Error & { code: string }).code = 'not_found';
          throw err;
        }
        return {
          status: 200,
          body: {
            id: completed.id,
            ticket_id: completed.ticket_id,
            message_id: completed.message_id,
            filename: completed.filename,
            mime_type: completed.mime_type,
            size_bytes: completed.size_bytes,
            status: completed.status,
            download_url: completed.download_url,
            created_at: completed.created_at,
          },
        };
      },
    }).catch((err: unknown) => {
      if (err instanceof Error && (err as Error & { code?: string }).code === 'not_found') {
        return problem(c, 404, 'Not found');
      }
      throw err;
    });
  });

  app.post('/customers/:ref/tickets/:id/close', async (c) => {
    const client = c.get('apiClient');
    const ref = c.req.param('ref').trim();
    const ticketId = c.req.param('id');

    const customer = await resolvePortalCustomer(db, client, ref);
    const actor = asCustomerActor(client, customer.id);
    const ticket = await getTicketForCustomer(db, actor, ticketId);
    if (!ticket) return problem(c, 404, 'Not found');

    return respondIdempotent(c, {
      db,
      body: { ref, ticket_id: ticketId, action: 'close' },
      run: async () => {
        if (ticket.status === 'resolved' || ticket.status === 'closed') {
          const detail = await ticketDetail(db, actor, ticket.id, storage);
          if (!detail) throw new Error('ticket disappeared');
          return { status: 200, body: detail };
        }

        const at = new Date().toISOString();
        try {
          const next = transitionTicket(
            {
              status: ticket.status,
              first_response_at: ticket.first_response_at ?? null,
              resolved_at: ticket.resolved_at ?? null,
              closed_at: ticket.closed_at ?? null,
            },
            'resolved',
            at,
          );
          await withTransaction(db, async (tx) => {
            await updateTicketWithEventAndOutbox(tx, {
              ticket_id: ticket.id,
              status: next.status,
              priority: ticket.priority,
              group_id: ticket.group_id,
              assignee_id: ticket.assignee_id,
              tags: ticket.tags,
              first_response_at: next.first_response_at,
              resolved_at: next.resolved_at,
              closed_at: next.closed_at,
              actor_type: 'customer',
              actor_id: customer.id,
              event_type: 'ticket.status_changed',
              event_data: {
                status: { from: ticket.status, to: next.status },
                reason: 'customer_close',
              },
            } satisfies UpdateTicketInput);
          });
        } catch (err) {
          if (err instanceof InvalidStatusTransitionError) {
            const conflict = new Error(err.message);
            (conflict as Error & { code: string }).code = 'conflict';
            throw conflict;
          }
          throw err;
        }

        const detail = await ticketDetail(db, actor, ticket.id, storage);
        if (!detail) throw new Error('ticket disappeared');
        return { status: 200, body: detail };
      },
    }).catch((err: unknown) => {
      if (err instanceof Error && (err as Error & { code?: string }).code === 'conflict') {
        return problem(c, 409, 'Conflict', err.message);
      }
      throw err;
    });
  });

  return app;
}
