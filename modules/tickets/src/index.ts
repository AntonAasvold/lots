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
  insertAttachmentWithEventAndOutbox,
  insertMessageWithEventAndOutbox,
  insertTicketWithEventAndOutbox,
  updateTicketWithEventAndOutbox,
  withTransaction,
  type CreateAttachmentInput,
  type CreateMessageInput,
  type CreateTicketInput,
  type CreatedAttachment,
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
  InvalidCursorError,
  findTicketByExternalRef,
  getTicketById,
  getTicketByNumber,
  getTicketForIntegration,
  listAttachmentsForTicket,
  listEventsForTicket,
  listMessagesForTicket,
  listTicketsForAgent,
  listTicketsForCustomer,
  listTicketsForIntegration,
  type AttachmentRow,
  type IntegrationListQuery,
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


