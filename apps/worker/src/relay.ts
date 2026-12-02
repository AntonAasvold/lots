import { getCustomersByIds } from '@lots/customers';
import {
  enqueueWebhookDeliveries,
  toCloudEvent,
  versionEventType,
  type CloudEvent,
  type SqlClient as IntegrationsSql,
} from '@lots/integrations';
import {
  claimUnpublishedOutbox,
  getTicketById,
  listMessagesForTicket,
  markOutboxPublished,
  withTransaction,
  type OutboxRow,
  type SqlClient as TicketsSql,
  type TicketRow,
} from '@lots/tickets';
import { log } from './log.ts';

export type RelayDb = TicketsSql & IntegrationsSql;

type AdminActor = {
  type: 'agent';
  id: string;
  role: 'admin';
  group_ids: string[];
};

const adminActor: AdminActor = {
  type: 'agent',
  id: 'agt_system_relay',
  role: 'admin',
  group_ids: [],
};

async function webhookTicketPayload(db: RelayDb, ticket: TicketRow) {
  const customers = await getCustomersByIds(db, [ticket.customer_id]);
  const customer = customers.get(ticket.customer_id);
  return {
    id: ticket.id,
    number: ticket.number,
    subject: ticket.subject,
    status: ticket.status,
    priority: ticket.priority,
    external_ref: ticket.external_ref,
    customer_external_ref: customer?.external_ref ?? '',
    updated_at: ticket.updated_at,
  };
}

async function buildCloudEvent(db: RelayDb, row: OutboxRow, ticket: TicketRow): Promise<CloudEvent> {
  const type = versionEventType(row.type);
  const ticketPayload = await webhookTicketPayload(db, ticket);
  const data: Record<string, unknown> = { ticket: ticketPayload };

  if (type === 'message.created.v1') {
    const messageId = typeof row.data.message_id === 'string' ? row.data.message_id : null;
    const messages = await listMessagesForTicket(db, ticket.id);
    const message = messageId ? messages.find((m) => m.id === messageId) : undefined;
    data.message = message
      ? {
          id: message.id,
          ticket_id: message.ticket_id,
          body: message.body,
          author_type: message.author_type,
          author_display_name: message.author_display_name,
          internal: message.internal,
          created_at: message.created_at,
        }
      : {
          id: messageId,
          ticket_id: ticket.id,
          body: '',
          author_type: 'system',
          author_display_name: null,
          internal: Boolean(row.data.internal),
          created_at: row.created_at,
        };
  }

  if (type === 'ticket.status_changed.v1' || type === 'ticket.assigned.v1' || type === 'ticket.updated.v1') {
    const { ticket_id: _omit, ...rest } = row.data;
    data.changes = rest;
  }

  return toCloudEvent({
    id: row.id,
    type,
    subject: ticket.id,
    time: row.created_at,
    data,
  });
}

async function clientAllowsInternal(db: RelayDb, apiClientId: string): Promise<boolean> {
  const { rows } = await db.query(
    `select scopes from integrations.api_clients where id = $1 and active = true`,
    [apiClientId],
  );
  const row = rows[0];
  if (!row) return false;
  const scopes = Array.isArray(row.scopes) ? row.scopes.map(String) : [];
  return scopes.includes('tickets:internal');
}

/**
 * One relay tick: tickets.outbox → integrations.webhook_deliveries (F6-02).
 */
export async function relayOutboxOnce(db: RelayDb, limit = 50): Promise<{ processed: number; deliveries: number }> {
  return withTransaction(db, async (tx) => {
    const pending = await claimUnpublishedOutbox(tx, limit);
    if (pending.length === 0) return { processed: 0, deliveries: 0 };

    let deliveries = 0;
    const publishedIds: string[] = [];

    for (const row of pending) {
      const ticket = await getTicketById(tx, adminActor, row.subject);
      if (!ticket) {
        log('warn', 'outbox subject missing ticket; marking published', {
          event_id: row.id,
          subject: row.subject,
        });
        publishedIds.push(row.id);
        continue;
      }

      if (!ticket.api_client_id) {
        // UI tickets without an API client have no webhook subscribers.
        publishedIds.push(row.id);
        continue;
      }

      const event = await buildCloudEvent(tx, row, ticket);
      const allowInternal = await clientAllowsInternal(tx, ticket.api_client_id);
      const created = await enqueueWebhookDeliveries(tx, {
        apiClientId: ticket.api_client_id,
        event,
        allowInternalMessages: allowInternal,
      });
      deliveries += created.length;
      publishedIds.push(row.id);
    }

    await markOutboxPublished(tx, publishedIds);
    return { processed: publishedIds.length, deliveries };
  });
}
