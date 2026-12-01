import { streamSSE } from 'hono/streaming';
import type { Context } from 'hono';
import { canReadTicket, getTicketById, type AgentActor } from '@lots/tickets';
import type { AuthenticatedAgent } from '../auth/oidc.ts';

export type ListenClient = {
  query: (text: string, params?: unknown[]) => Promise<unknown>;
  on: (event: 'notification', listener: (msg: PgNotification) => void) => void;
  removeListener: (event: 'notification', listener: (msg: PgNotification) => void) => void;
  end: () => Promise<void>;
};

export type PgNotification = {
  channel: string;
  payload?: string;
};

type Db = {
  query: (
    text: string,
    params?: unknown[],
  ) => Promise<{ rows: Array<Record<string, unknown>> }>;
};

function asAgentActor(agent: AuthenticatedAgent): AgentActor {
  return {
    type: 'agent',
    id: agent.id,
    role: agent.role,
    group_ids: agent.groups.map((g) => g.id),
  };
}

export async function handleAgentStream(
  c: Context<{ Variables: { requestId: string; agent: AuthenticatedAgent } }>,
  deps: {
    db: Db;
    createListenClient: () => Promise<ListenClient>;
  },
): Promise<Response> {
  const agent = c.get('agent');
  const actor = asAgentActor(agent);

  return streamSSE(c, async (stream) => {
    const client = await deps.createListenClient();
    let closed = false;

    const onNotification = (msg: PgNotification): void => {
      void (async () => {
        if (closed) return;
        try {
          if (msg.channel === 'ticket_changed' && msg.payload) {
            const ticket = await getTicketById(deps.db, actor, msg.payload);
            if (!ticket) return;
            // Re-check policy for clarity (getTicketById already filters).
            if (!canReadTicket(actor, ticket)) return;
            await stream.writeSSE({
              event: 'ticket.changed',
              data: JSON.stringify({
                ticket_id: ticket.id,
                number: ticket.number,
                status: ticket.status,
              }),
            });
            return;
          }

          if (msg.channel === 'agent_notification' && msg.payload) {
            const data = JSON.parse(msg.payload) as {
              id: string;
              agent_id: string;
              ticket_id: string;
              type: string;
            };
            if (data.agent_id !== agent.id) return;
            await stream.writeSSE({
              event: 'notification.created',
              data: JSON.stringify({
                id: data.id,
                ticket_id: data.ticket_id,
                type: data.type,
              }),
            });
          }
        } catch {
          // Drop malformed payloads; keep the stream alive.
        }
      })();
    };

    await client.query('listen ticket_changed');
    await client.query('listen agent_notification');
    client.on('notification', onNotification);

    await stream.writeSSE({
      event: 'ready',
      data: JSON.stringify({ agent_id: agent.id }),
    });

    const cleanup = async () => {
      if (closed) return;
      closed = true;
      client.removeListener('notification', onNotification);
      try {
        await client.query('unlisten ticket_changed');
        await client.query('unlisten agent_notification');
      } catch {
        // ignore
      }
      await client.end().catch(() => undefined);
    };

    stream.onAbort(() => {
      void cleanup();
    });

    try {
      while (!closed) {
        await stream.sleep(15000);
        if (closed) break;
        await stream.writeSSE({ event: 'ping', data: '{}' });
      }
    } finally {
      await cleanup();
    }
  });
}
