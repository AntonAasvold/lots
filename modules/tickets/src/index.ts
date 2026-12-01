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
  insertMessageWithEventAndOutbox,
  insertTicketWithEventAndOutbox,
  updateTicketWithEventAndOutbox,
  withTransaction,
  type CreateMessageInput,
  type CreateTicketInput,
  type CreatedMessage,
  type CreatedTicket,
  type SqlClient,
  type TicketWriteHooks,
  type UpdateTicketInput,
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
  getTicketById,
  getTicketByNumber,
  listAttachmentsForTicket,
  listEventsForTicket,
  listMessagesForTicket,
  listTicketsForAgent,
  listTicketsForCustomer,
  type ListTicketsQuery,
  type TicketQueue,
  type TicketRow,
} from './queries.ts';

export {
  insertNotification,
  listNotificationsForAgent,
  markNotificationsRead,
  type NotificationRow,
} from './notifications.ts';


