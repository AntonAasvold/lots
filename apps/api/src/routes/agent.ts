import { Hono } from 'hono';
import { getCustomerById, listCustomers, resolveCustomer } from '@lots/customers';
import { isAgentInGroup, listAgents } from '@lots/identity';
import {
  InvalidStatusTransitionError,
  applyPublicAgentReply,
  canUpdateTicket,
  getTicketByNumber,
  insertMessageWithEventAndOutbox,
  insertNotification,
  insertTicketWithEventAndOutbox,
  listAttachmentsForTicket,
  listEventsForTicket,
  listMessagesForTicket,
  listNotificationsForAgent,
  listTicketsForAgent,
  listTicketsForCustomer,
  markNotificationsRead,
  transitionTicket,
  updateTicketWithEventAndOutbox,
  withTransaction,
  type ListTicketsQuery,
  type TicketQueue,
  type TicketRow,
  type TicketStatus,
  type UpdateTicketInput,
} from '@lots/tickets';
import type { ObjectStore } from '@lots/storage';
import type { AuthenticatedAgent } from '../auth/oidc.ts';
import {
  AttachmentValidationError,
  completeAttachmentUpload,
  createAttachmentUpload,
  withSignedDownloadUrls,
} from '../attachments.ts';
import { findIdempotency, hashRequestBody, saveIdempotency } from '../idempotency.ts';
import { problem } from '../problem.ts';
import { adminRoutes } from './admin.ts';
import { handleAgentStream, type ListenClient } from './stream.ts';

type Variables = {
  requestId: string;
  agent: AuthenticatedAgent;
};

type Db = {
  query: (
    text: string,
    params?: unknown[],
  ) => Promise<{ rows: Array<Record<string, unknown>> }>;
};

type CreateTicketBody = {
  subject?: string;
  description?: string;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  group_id?: string;
  assignee_id?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
  customer?: {
    id?: string;
    name?: string;
    email?: string;
    phone?: string;
    external_ref?: string;
  };
};

type PatchTicketBody = {
  status?: TicketStatus;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  group_id?: string | null;
  assignee_id?: string | null;
  tags?: string[];
};

type CreateMessageBody = {
  body?: string;
  internal?: boolean;
};

function asAgentActor(agent: AuthenticatedAgent) {
  return {
    type: 'agent' as const,
    id: agent.id,
    role: agent.role,
    group_ids: agent.groups.map((g) => g.id),
  };
}

async function customerNames(db: Db, ids: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (ids.length === 0) return map;
  const { rows } = await db.query(`select id, name from customers.customers where id = any($1::text[])`, [
    ids,
  ]);
  for (const row of rows) map.set(String(row.id), String(row.name));
  return map;
}

function publicAttachments(
  rows: Awaited<ReturnType<typeof listAttachmentsForTicket>>,
) {
  return rows.map((row) => ({
    id: row.id,
    ticket_id: row.ticket_id,
    message_id: row.message_id,
    filename: row.filename,
    mime_type: row.mime_type,
    size_bytes: row.size_bytes,
    status: row.status,
    download_url: row.download_url,
    created_at: row.created_at,
  }));
}

async function ticketDetail(db: Db, ticket: TicketRow, store?: ObjectStore) {
  const [messages, attachmentsRaw, names] = await Promise.all([
    listMessagesForTicket(db, ticket.id),
    listAttachmentsForTicket(db, ticket.id),
    customerNames(db, [ticket.customer_id]),
  ]);
  const attachments = publicAttachments(await withSignedDownloadUrls(store, attachmentsRaw));
  return {
    id: ticket.id,
    number: ticket.number,
    subject: ticket.subject,
    description: ticket.description ?? '',
    status: ticket.status,
    priority: ticket.priority,
    group_id: ticket.group_id,
    assignee_id: ticket.assignee_id,
    customer_id: ticket.customer_id,
    customer_name: names.get(ticket.customer_id) ?? '',
    source: ticket.source,
    api_client_id: ticket.api_client_id,
    external_ref: ticket.external_ref,
    tags: ticket.tags,
    metadata: ticket.metadata ?? {},
    created_at: ticket.created_at,
    updated_at: ticket.updated_at,
    first_response_at: ticket.first_response_at ?? null,
    resolved_at: ticket.resolved_at ?? null,
    closed_at: ticket.closed_at ?? null,
    messages,
    attachments,
  };
}

function requireIdempotencyKey(raw: string | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  return raw.trim().slice(0, 256);
}

export function agentRoutes(
  db: Db,
  opts: {
    createListenClient?: () => Promise<ListenClient>;
    storage?: ObjectStore;
  } = {},
): Hono<{ Variables: Variables }> {
  const app = new Hono<{ Variables: Variables }>();
  const storage = opts.storage;

  app.get('/me', (c) => {
    const agent = c.get('agent');
    return c.json({
      id: agent.id,
      display_name: agent.display_name,
      email: agent.email,
      role: agent.role,
      active: agent.active,
      groups: agent.groups.map((g) => ({
        id: g.id,
        name: g.name,
        description: g.description,
        active: g.active,
      })),
    });
  });

  app.get('/agents', async (c) => {
    const agent = c.get('agent');
    const groupId = c.req.query('group_id') || undefined;
    const limitRaw = c.req.query('limit');
    const limit = limitRaw ? Number(limitRaw) : undefined;
    if (agent.role !== 'admin') {
      if (!groupId) {
        return problem(c, 422, 'Unprocessable Entity', 'group_id is required');
      }
      if (!agent.groups.some((g) => g.id === groupId)) {
        return problem(c, 403, 'Forbidden', 'Not a member of this group');
      }
      const member = await isAgentInGroup(db, agent.id, groupId);
      if (!member) {
        return problem(c, 403, 'Forbidden', 'Not a member of this group');
      }
    }
    const page = await listAgents(db, {
      group_id: groupId,
      limit: Number.isFinite(limit) ? limit : undefined,
    });
    return c.json(page);
  });

  app.get('/tickets', async (c) => {
    const agent = c.get('agent');
    const query: ListTicketsQuery = {
      queue: c.req.query('queue') as TicketQueue | undefined,
      status: c.req.queries('status') as TicketStatus[] | undefined,
      priority: c.req.queries('priority') as ListTicketsQuery['priority'],
      group_id: c.req.query('group_id'),
      assignee_id: c.req.query('assignee_id'),
      tag: c.req.query('tag'),
      source: c.req.query('source') as ListTicketsQuery['source'],
      q: c.req.query('q'),
      sort: (c.req.query('sort') as ListTicketsQuery['sort']) ?? 'updated_at',
      order: (c.req.query('order') as ListTicketsQuery['order']) ?? 'desc',
      limit: c.req.query('limit') ? Number(c.req.query('limit')) : 50,
      cursor: c.req.query('cursor'),
    };

    const page = await listTicketsForAgent(db, asAgentActor(agent), query);
    const names = await customerNames(
      db,
      page.data.map((t) => t.customer_id),
    );
    return c.json({
      data: page.data.map((t) => ({
        id: t.id,
        number: t.number,
        subject: t.subject,
        status: t.status,
        priority: t.priority,
        group_id: t.group_id,
        assignee_id: t.assignee_id,
        customer_id: t.customer_id,
        customer_name: names.get(t.customer_id) ?? '',
        source: t.source,
        tags: t.tags,
        updated_at: t.updated_at,
        created_at: t.created_at,
      })),
      next_cursor: page.next_cursor,
    });
  });

  app.post('/tickets', async (c) => {
    const agent = c.get('agent');
    const actor = asAgentActor(agent);
    const idemKey = requireIdempotencyKey(c.req.header('Idempotency-Key'));
    if (!idemKey) return problem(c, 400, 'Bad Request', 'Idempotency-Key is required');

    const body = (await c.req.json().catch(() => null)) as CreateTicketBody | null;
    if (!body || typeof body.subject !== 'string' || !body.subject.trim()) {
      return problem(c, 422, 'Unprocessable Entity', 'subject is required');
    }
    if (!body.customer || typeof body.customer.name !== 'string' || !body.customer.name.trim()) {
      return problem(c, 422, 'Unprocessable Entity', 'customer.name is required');
    }

    const scope = `agent:${agent.id}`;
    const requestHash = hashRequestBody(body);
    const existing = await findIdempotency(db, scope, idemKey);
    if (existing) {
      if (existing.request_hash !== requestHash) {
        return problem(c, 409, 'Conflict', 'Idempotency-Key reused with a different body');
      }
      return c.json(existing.response, existing.status_code as 201);
    }

    const groupId = body.group_id ?? null;
    let assigneeId = body.assignee_id ?? null;
    if (actor.role !== 'admin') {
      if (groupId && !actor.group_ids.includes(groupId)) {
        return problem(c, 422, 'Unprocessable Entity', 'group_id is not one of your groups');
      }
      if (!groupId && !assigneeId) assigneeId = agent.id;
      if (groupId && !assigneeId && !actor.group_ids.includes(groupId)) {
        return problem(c, 422, 'Unprocessable Entity', 'group_id is not one of your groups');
      }
    }

    try {
      const created = await withTransaction(db, async (tx) => {
        const customer = await resolveCustomer(tx, {
          id: body.customer?.id,
          name: body.customer!.name!.trim(),
          email: body.customer?.email,
          phone: body.customer?.phone,
          external_ref: body.customer?.external_ref,
        });
        return insertTicketWithEventAndOutbox(tx, {
          subject: body.subject!.trim(),
          description: body.description ?? '',
          customer_id: customer.id,
          source: 'ui',
          priority: body.priority ?? 'normal',
          group_id: groupId,
          assignee_id: assigneeId,
          tags: body.tags ?? [],
          metadata: body.metadata ?? {},
          created_by: agent.id,
          actor_type: 'agent',
          actor_id: agent.id,
        });
      });

      const ticket = await getTicketByNumber(db, actor, created.number);
      if (!ticket) return problem(c, 500, 'Internal Server Error', 'created ticket not readable');
      const detail = await ticketDetail(db, ticket, storage);
      await saveIdempotency(db, scope, idemKey, requestHash, 201, detail);
      return c.json(detail, 201);
    } catch (err) {
      if (err instanceof Error && (err as Error & { code?: string }).code === 'customer_not_found') {
        return problem(c, 422, 'Unprocessable Entity', err.message);
      }
      throw err;
    }
  });

  app.get('/tickets/:number', async (c) => {
    const agent = c.get('agent');
    const number = Number(c.req.param('number'));
    if (!Number.isFinite(number)) return problem(c, 404, 'Not found');
    const ticket = await getTicketByNumber(db, asAgentActor(agent), number);
    if (!ticket) return problem(c, 404, 'Not found');
    return c.json(await ticketDetail(db, ticket, storage));
  });

  app.patch('/tickets/:number', async (c) => {
    const agent = c.get('agent');
    const actor = asAgentActor(agent);
    const number = Number(c.req.param('number'));
    if (!Number.isFinite(number)) return problem(c, 404, 'Not found');

    const ticket = await getTicketByNumber(db, actor, number);
    if (!ticket) return problem(c, 404, 'Not found');
    if (!canUpdateTicket(actor, ticket)) return problem(c, 404, 'Not found');

    const body = (await c.req.json().catch(() => null)) as PatchTicketBody | null;
    if (!body || Object.keys(body).length === 0) {
      return problem(c, 422, 'Unprocessable Entity', 'at least one field is required');
    }

    const nextGroup = body.group_id !== undefined ? body.group_id : ticket.group_id;
    const nextAssignee = body.assignee_id !== undefined ? body.assignee_id : ticket.assignee_id;
    const nextPriority = body.priority ?? (ticket.priority as PatchTicketBody['priority']);
    const nextTags = body.tags ?? ticket.tags;

    if (actor.role !== 'admin' && nextGroup && !actor.group_ids.includes(nextGroup)) {
      return problem(c, 422, 'Unprocessable Entity', 'group_id is not one of your groups');
    }

    let nextState = {
      status: ticket.status,
      first_response_at: ticket.first_response_at ?? null,
      resolved_at: ticket.resolved_at ?? null,
      closed_at: ticket.closed_at ?? null,
    };

    try {
      if (body.status) {
        nextState = transitionTicket(nextState, body.status);
      }
    } catch (err) {
      if (err instanceof InvalidStatusTransitionError) {
        return problem(c, 409, 'Conflict', err.message);
      }
      throw err;
    }

    const eventData: Record<string, unknown> = {};
    if (body.status && body.status !== ticket.status) {
      eventData.status = { from: ticket.status, to: body.status };
    }
    if (body.priority && body.priority !== ticket.priority) {
      eventData.priority = { from: ticket.priority, to: body.priority };
    }
    if (body.group_id !== undefined && body.group_id !== ticket.group_id) {
      eventData.group_id = { from: ticket.group_id, to: body.group_id };
    }
    if (body.assignee_id !== undefined && body.assignee_id !== ticket.assignee_id) {
      eventData.assignee_id = { from: ticket.assignee_id, to: body.assignee_id };
    }
    if (body.tags && JSON.stringify(body.tags) !== JSON.stringify(ticket.tags)) {
      eventData.tags = { from: ticket.tags, to: body.tags };
    }

    const eventType =
      body.status && body.status !== ticket.status
        ? body.status === 'closed'
          ? 'ticket.closed'
          : 'ticket.status_changed'
        : body.assignee_id !== undefined && body.assignee_id !== ticket.assignee_id
          ? 'ticket.assigned'
          : 'ticket.updated';

    await withTransaction(db, async (tx) => {
      await updateTicketWithEventAndOutbox(tx, {
        ticket_id: ticket.id,
        status: nextState.status,
        priority: nextPriority ?? ticket.priority,
        group_id: nextGroup,
        assignee_id: nextAssignee,
        tags: nextTags,
        first_response_at: nextState.first_response_at,
        resolved_at: nextState.resolved_at,
        closed_at: nextState.closed_at,
        actor_type: 'agent',
        actor_id: agent.id,
        event_type: eventType,
        event_data: eventData,
      } satisfies UpdateTicketInput);

      // WRK-06: notify newly assigned agent (not self).
      if (
        nextAssignee &&
        nextAssignee !== ticket.assignee_id &&
        nextAssignee !== agent.id
      ) {
        await insertNotification(tx, {
          agent_id: nextAssignee,
          ticket_id: ticket.id,
          type: 'ticket.assigned',
        });
      }
    });

    const updated = await getTicketByNumber(db, actor, number);
    if (!updated) return problem(c, 404, 'Not found');
    return c.json(await ticketDetail(db, updated, storage));
  });

  app.post('/tickets/:number/messages', async (c) => {
    const agent = c.get('agent');
    const actor = asAgentActor(agent);
    const number = Number(c.req.param('number'));
    if (!Number.isFinite(number)) return problem(c, 404, 'Not found');

    const idemKey = requireIdempotencyKey(c.req.header('Idempotency-Key'));
    if (!idemKey) return problem(c, 400, 'Bad Request', 'Idempotency-Key is required');

    const ticket = await getTicketByNumber(db, actor, number);
    if (!ticket) return problem(c, 404, 'Not found');
    if (!canUpdateTicket(actor, ticket)) return problem(c, 404, 'Not found');

    const body = (await c.req.json().catch(() => null)) as CreateMessageBody | null;
    if (!body || typeof body.body !== 'string' || !body.body.trim()) {
      return problem(c, 422, 'Unprocessable Entity', 'body is required');
    }
    const internal = Boolean(body.internal);

    const scope = `agent:${agent.id}`;
    const requestHash = hashRequestBody({ number, ...body });
    const existing = await findIdempotency(db, scope, idemKey);
    if (existing) {
      if (existing.request_hash !== requestHash) {
        return problem(c, 409, 'Conflict', 'Idempotency-Key reused with a different body');
      }
      return c.json(existing.response, existing.status_code as 201);
    }

    const at = new Date().toISOString();
    let nextState = {
      status: ticket.status,
      first_response_at: ticket.first_response_at ?? null,
      resolved_at: ticket.resolved_at ?? null,
      closed_at: ticket.closed_at ?? null,
    };
    if (!internal) {
      try {
        nextState = applyPublicAgentReply(nextState, at);
      } catch (err) {
        if (err instanceof InvalidStatusTransitionError) {
          return problem(c, 409, 'Conflict', err.message);
        }
        throw err;
      }
    }

    const message = await withTransaction(db, async (tx) => {
      const created = await insertMessageWithEventAndOutbox(tx, {
        ticket_id: ticket.id,
        body: body.body!.trim(),
        internal,
        author_type: 'agent',
        author_id: agent.id,
        author_display_name: agent.display_name,
      });

      if (
        nextState.status !== ticket.status ||
        nextState.first_response_at !== (ticket.first_response_at ?? null)
      ) {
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
          actor_type: 'agent',
          actor_id: agent.id,
          event_type:
            nextState.status !== ticket.status ? 'ticket.status_changed' : 'ticket.updated',
          event_data: {
            ...(nextState.status !== ticket.status
              ? { status: { from: ticket.status, to: nextState.status } }
              : {}),
            first_response_at: nextState.first_response_at,
            reason: 'public_agent_reply',
          },
        } satisfies UpdateTicketInput);
      }

      return created;
    });

    await saveIdempotency(db, scope, idemKey, requestHash, 201, message);
    return c.json(message, 201);
  });

  app.post('/tickets/:number/attachments', async (c) => {
    const agent = c.get('agent');
    const actor = asAgentActor(agent);
    const number = Number(c.req.param('number'));
    if (!Number.isFinite(number)) return problem(c, 404, 'Not found');

    const idemKey = requireIdempotencyKey(c.req.header('Idempotency-Key'));
    if (!idemKey) return problem(c, 400, 'Bad Request', 'Idempotency-Key is required');
    if (!storage) return problem(c, 503, 'Service Unavailable', 'Object storage is not configured');

    const ticket = await getTicketByNumber(db, actor, number);
    if (!ticket) return problem(c, 404, 'Not found');
    if (!canUpdateTicket(actor, ticket)) return problem(c, 404, 'Not found');

    const body = (await c.req.json().catch(() => null)) as {
      filename?: string;
      mime_type?: string;
      size_bytes?: number;
      message_id?: string;
    } | null;
    if (!body) return problem(c, 422, 'Unprocessable Entity', 'body is required');

    const scope = `agent:${agent.id}`;
    const requestHash = hashRequestBody({ number, ...body });
    const existing = await findIdempotency(db, scope, idemKey);
    if (existing) {
      if (existing.request_hash !== requestHash) {
        return problem(c, 409, 'Conflict', 'Idempotency-Key reused with a different body');
      }
      return c.json(existing.response, existing.status_code as 201);
    }

    try {
      const upload = await createAttachmentUpload({
        db,
        store: storage,
        ticketId: ticket.id,
        body,
        uploadedByType: 'agent',
        actorId: agent.id,
      });
      await saveIdempotency(db, scope, idemKey, requestHash, 201, upload);
      return c.json(upload, 201);
    } catch (err) {
      if (err instanceof AttachmentValidationError) {
        if (err.message.startsWith('File too large')) {
          return problem(c, 413, 'Payload Too Large', err.message);
        }
        return problem(c, 422, 'Unprocessable Entity', err.message);
      }
      throw err;
    }
  });

  app.post('/tickets/:number/attachments/:id/complete', async (c) => {
    const agent = c.get('agent');
    const actor = asAgentActor(agent);
    const number = Number(c.req.param('number'));
    if (!Number.isFinite(number)) return problem(c, 404, 'Not found');

    const idemKey = requireIdempotencyKey(c.req.header('Idempotency-Key'));
    if (!idemKey) return problem(c, 400, 'Bad Request', 'Idempotency-Key is required');

    const ticket = await getTicketByNumber(db, actor, number);
    if (!ticket) return problem(c, 404, 'Not found');
    if (!canUpdateTicket(actor, ticket)) return problem(c, 404, 'Not found');

    const attachmentId = c.req.param('id');
    const scope = `agent:${agent.id}`;
    const requestHash = hashRequestBody({ number, attachment_id: attachmentId, complete: true });
    const existing = await findIdempotency(db, scope, idemKey);
    if (existing) {
      if (existing.request_hash !== requestHash) {
        return problem(c, 409, 'Conflict', 'Idempotency-Key reused with a different body');
      }
      return c.json(existing.response, existing.status_code as 200);
    }

    const completed = await completeAttachmentUpload({
      db,
      ticketId: ticket.id,
      attachmentId,
      actorType: 'agent',
      actorId: agent.id,
      store: storage,
    });
    if (!completed) return problem(c, 404, 'Not found');
    const body = {
      id: completed.id,
      ticket_id: completed.ticket_id,
      message_id: completed.message_id,
      filename: completed.filename,
      mime_type: completed.mime_type,
      size_bytes: completed.size_bytes,
      status: completed.status,
      download_url: completed.download_url,
      created_at: completed.created_at,
    };
    await saveIdempotency(db, scope, idemKey, requestHash, 200, body);
    return c.json(body);
  });

  app.get('/tickets/:number/events', async (c) => {
    const agent = c.get('agent');
    const number = Number(c.req.param('number'));
    if (!Number.isFinite(number)) return problem(c, 404, 'Not found');
    const ticket = await getTicketByNumber(db, asAgentActor(agent), number);
    if (!ticket) return problem(c, 404, 'Not found');
    const page = await listEventsForTicket(db, ticket.id, {
      limit: c.req.query('limit') ? Number(c.req.query('limit')) : 50,
      cursor: c.req.query('cursor'),
    });
    return c.json(page);
  });

  app.get('/customers', async (c) => {
    const page = await listCustomers(db, {
      q: c.req.query('q'),
      limit: c.req.query('limit') ? Number(c.req.query('limit')) : 50,
      cursor: c.req.query('cursor'),
    });
    return c.json(page);
  });

  app.get('/customers/:id', async (c) => {
    const agent = c.get('agent');
    const id = c.req.param('id');
    const customer = await getCustomerById(db, id);
    if (!customer) return problem(c, 404, 'Not found');

    const tickets = await listTicketsForCustomer(db, asAgentActor(agent), id);
    const names = await customerNames(
      db,
      tickets.map((t) => t.customer_id),
    );
    return c.json({
      id: customer.id,
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      external_ref: customer.external_ref,
      metadata: customer.metadata,
      tickets: tickets.map((t) => ({
        id: t.id,
        number: t.number,
        subject: t.subject,
        status: t.status,
        priority: t.priority,
        group_id: t.group_id,
        assignee_id: t.assignee_id,
        customer_id: t.customer_id,
        customer_name: names.get(t.customer_id) ?? customer.name,
        source: t.source,
        tags: t.tags,
        updated_at: t.updated_at,
        created_at: t.created_at,
      })),
    });
  });

  app.get('/notifications', async (c) => {
    const agent = c.get('agent');
    const unreadOnly = c.req.query('unread_only');
    const page = await listNotificationsForAgent(db, agent.id, {
      unread_only: unreadOnly === 'true' || unreadOnly === '1',
      limit: c.req.query('limit') ? Number(c.req.query('limit')) : 50,
      cursor: c.req.query('cursor'),
    });
    return c.json(page);
  });

  app.patch('/notifications', async (c) => {
    const agent = c.get('agent');
    const body = (await c.req.json().catch(() => null)) as {
      ids?: string[];
      mark_all_read?: boolean;
    } | null;
    if (!body || (!body.mark_all_read && (!body.ids || body.ids.length === 0))) {
      return problem(c, 400, 'Bad Request', 'ids or mark_all_read is required');
    }
    const updated = await markNotificationsRead(db, agent.id, {
      ids: body.ids,
      mark_all_read: Boolean(body.mark_all_read),
    });
    return c.json({ updated });
  });

  app.get('/stream', async (c) => {
    if (!opts.createListenClient) {
      return problem(c, 503, 'Service Unavailable', 'SSE listen client is not configured');
    }
    return handleAgentStream(c, {
      db,
      createListenClient: opts.createListenClient,
    });
  });

  app.route('/admin', adminRoutes(db));

  return app;
}
