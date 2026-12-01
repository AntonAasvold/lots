/** Ticket lifecycle statuses (TCK-02). */
export const TICKET_STATUSES = [
  'new',
  'open',
  'pending_customer',
  'pending_internal',
  'resolved',
  'closed',
] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number];

/**
 * Allowed transitions. Closed never reopens (TCK-09); a new customer message
 * on a closed ticket creates a new linked ticket elsewhere.
 */
export const ALLOWED_TRANSITIONS: Record<TicketStatus, readonly TicketStatus[]> = {
  new: ['open', 'pending_customer', 'pending_internal', 'resolved', 'closed'],
  open: ['pending_customer', 'pending_internal', 'resolved', 'closed'],
  pending_customer: ['open', 'pending_internal', 'resolved', 'closed'],
  pending_internal: ['open', 'pending_customer', 'resolved', 'closed'],
  resolved: ['open', 'closed'],
  closed: [],
};

export class InvalidStatusTransitionError extends Error {
  readonly code = 'invalid_status_transition';

  constructor(
    readonly from: TicketStatus,
    readonly to: TicketStatus,
  ) {
    super(`Invalid ticket status transition: ${from} -> ${to}`);
    this.name = 'InvalidStatusTransitionError';
  }
}

export function canTransition(from: TicketStatus, to: TicketStatus): boolean {
  if (from === to) return true;
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertTransition(from: TicketStatus, to: TicketStatus): void {
  if (!canTransition(from, to)) {
    throw new InvalidStatusTransitionError(from, to);
  }
}

export type TicketState = {
  status: TicketStatus;
  first_response_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
};

export function transitionTicket(
  ticket: TicketState,
  to: TicketStatus,
  at: string = new Date().toISOString(),
): TicketState {
  assertTransition(ticket.status, to);
  if (ticket.status === to) return ticket;

  return {
    ...ticket,
    status: to,
    resolved_at: to === 'resolved' ? at : to === 'open' || to === 'pending_customer' || to === 'pending_internal' || to === 'new' ? null : ticket.resolved_at,
    closed_at: to === 'closed' ? at : to === 'resolved' ? ticket.closed_at : null,
  };
}

/** MSG-06: a customer reply on pending_customer reopens to open. */
export function applyCustomerReply(ticket: TicketState, at: string = new Date().toISOString()): TicketState {
  if (ticket.status === 'closed') {
    throw new InvalidStatusTransitionError('closed', 'open');
  }
  if (ticket.status === 'pending_customer') {
    return transitionTicket(ticket, 'open', at);
  }
  return ticket;
}

/** MSG-07: first public agent reply sets first_response_at; new becomes open. */
export function applyPublicAgentReply(ticket: TicketState, at: string = new Date().toISOString()): TicketState {
  let next = ticket;
  if (ticket.status === 'new') {
    next = transitionTicket(next, 'open', at);
  }
  if (next.first_response_at === null) {
    next = { ...next, first_response_at: at };
  }
  return next;
}
