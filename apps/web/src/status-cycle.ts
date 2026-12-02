/** Next status for the `s` shortcut (mirrors tickets ALLOWED_TRANSITIONS). */

export const TICKET_STATUSES = [
  'new',
  'open',
  'pending_customer',
  'pending_internal',
  'resolved',
  'closed',
] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number];

const ALLOWED: Record<TicketStatus, readonly TicketStatus[]> = {
  new: ['open', 'pending_customer', 'pending_internal', 'resolved', 'closed'],
  open: ['pending_customer', 'pending_internal', 'resolved', 'closed'],
  pending_customer: ['open', 'pending_internal', 'resolved', 'closed'],
  pending_internal: ['open', 'pending_customer', 'resolved', 'closed'],
  resolved: ['open', 'closed'],
  closed: [],
};

export function nextStatus(from: string): TicketStatus | null {
  if (!TICKET_STATUSES.includes(from as TicketStatus)) return null;
  const options = ALLOWED[from as TicketStatus];
  return options[0] ?? null;
}
