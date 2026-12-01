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

export {
  insertTicketWithEventAndOutbox,
  withTransaction,
  type CreateTicketInput,
  type CreatedTicket,
  type SqlClient,
  type TicketWriteHooks,
} from './repository.ts';

export {
  canReadInternalMessages,
  canReadTicket,
  canUpdateTicket,
  type Actor,
  type AgentActor,
  type CustomerActor,
  type IntegrationActor,
  type TicketAccess,
} from './policy.ts';

export {
  getTicketByNumber,
  listAttachmentsForTicket,
  listEventsForTicket,
  listMessagesForTicket,
  listTicketsForAgent,
  type ListTicketsQuery,
  type TicketQueue,
  type TicketRow,
} from './queries.ts';


