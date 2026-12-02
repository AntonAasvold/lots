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
  markAttachmentReadyWithEventAndOutbox,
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
  CUSTOMER_TICKET_STATUSES,
  InvalidCursorError,
  findTicketByExternalRef,
  getCustomerTicket,
  getTicketById,
  getTicketByNumber,
  getTicketForCustomer,
  getTicketForIntegration,
  getAttachmentForTicket,
  listAttachmentsForTicket,
  listCustomerMessages,
  listCustomerTickets,
  listEventsForTicket,
  listMessagesForTicket,
  listTicketsForAgent,
  listTicketsForCustomer,
  listTicketsForIntegration,
  type AttachmentRow,
  type CustomerListQuery,
  type CustomerMessageRow,
  type CustomerTicketRow,
  type CustomerTicketStatus,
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

export {
  claimUnpublishedOutbox,
  markOutboxPublished,
  type OutboxRow,
} from './outbox.ts';

export {
  autoCloseResolvedTicketsOnce,
  purgeExpiredTicketIdempotencyKeys,
  type AutoCloseOptions,
} from './jobs.ts';


