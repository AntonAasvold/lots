export const workspace = 'tickets' as const;

export {
  ALLOWED_TRANSITIONS,
  TICKET_STATUSES,
  InvalidStatusTransitionError,
  applyCustomerReply,
  applyPublicAgentReply,
  assertTransition,
  canTransition,
  transitionTicket,
  type TicketState,
  type TicketStatus,
} from './status.ts';
