import { Hono } from 'hono';
import {
  getTicketByNumber,
  listAttachmentsForTicket,
  listEventsForTicket,
  listMessagesForTicket,
  listTicketsForAgent,
  type ListTicketsQuery,
  type TicketQueue,
  type TicketStatus,
} from '@lots/tickets';
import type { AuthenticatedAgent } from '../auth/oidc.ts';
import { problem } from '../problem.ts';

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

export function agentRoutes(db: Db): Hono<{ Variables: Variables }> {
  const app = new Hono<{ Variables: Variables }>();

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

  app.get('/tickets/:number', async (c) => {
    const agent = c.get('agent');
    const number = Number(c.req.param('number'));
    if (!Number.isFinite(number)) return problem(c, 404, 'Not found');
    const ticket = await getTicketByNumber(db, asAgentActor(agent), number);
    if (!ticket) return problem(c, 404, 'Not found');
    const [messages, attachments, names] = await Promise.all([
      listMessagesForTicket(db, ticket.id),
      listAttachmentsForTicket(db, ticket.id),
      customerNames(db, [ticket.customer_id]),
    ]);
    return c.json({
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
    });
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

  return app;
}
