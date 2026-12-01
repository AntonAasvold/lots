/** Authorization for ticket access (NFR-01). Pure functions, no I/O. */

export type TicketAccess = {
  id: string;
  group_id: string | null;
  assignee_id: string | null;
  customer_id: string;
  api_client_id: string | null;
};

export type AgentActor = {
  type: 'agent';
  id: string;
  role: 'admin' | 'agent';
  group_ids: readonly string[];
};

export type IntegrationActor = {
  type: 'integration';
  api_client_id: string;
  scopes: readonly string[];
};

export type CustomerActor = {
  type: 'customer';
  api_client_id: string;
  customer_id: string;
};

export type Actor = AgentActor | IntegrationActor | CustomerActor;

export function canReadTicket(actor: Actor, ticket: TicketAccess): boolean {
  switch (actor.type) {
    case 'agent':
      if (actor.role === 'admin') return true;
      if (ticket.assignee_id === actor.id) return true;
      if (ticket.group_id && actor.group_ids.includes(ticket.group_id)) return true;
      return false;
    case 'integration':
      // INT-05: only own tickets unless a broader scope is added later.
      return ticket.api_client_id === actor.api_client_id;
    case 'customer':
      return (
        ticket.api_client_id === actor.api_client_id && ticket.customer_id === actor.customer_id
      );
  }
}

export function canUpdateTicket(actor: Actor, ticket: TicketAccess): boolean {
  switch (actor.type) {
    case 'agent':
      return canReadTicket(actor, ticket);
    case 'integration':
      return (
        canReadTicket(actor, ticket) &&
        (actor.scopes.includes('tickets:write') || actor.scopes.includes('tickets:internal'))
      );
    case 'customer':
      // Customers reply via dedicated endpoints; they do not patch ticket fields.
      return false;
  }
}

export function canReadInternalMessages(actor: Actor): boolean {
  switch (actor.type) {
    case 'agent':
      return true;
    case 'integration':
      return actor.scopes.includes('tickets:internal');
    case 'customer':
      return false;
  }
}
