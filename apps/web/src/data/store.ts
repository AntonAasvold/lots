/**
 * In-memory ticket cache updated by SSE (F3-02). Views subscribe via events.
 */
export type TicketSummary = {
  id: string;
  number: number;
  subject: string;
  status: string;
  priority: string;
  group_id?: string | null;
  assignee_id?: string | null;
  customer_id: string;
  customer_name?: string;
  source?: string;
  tags?: string[];
  updated_at: string;
  created_at: string;
};

export type StoreEvent =
  | { type: 'tickets.set'; queueKey: string; tickets: TicketSummary[] }
  | { type: 'ticket.changed'; ticket_id: string; number?: number; status?: string }
  | { type: 'notification.created'; id: string; ticket_id: string; notificationType: string }
  | { type: 'ready' };

type Listener = (event: StoreEvent) => void;

export class TicketStore {
  private ticketsByQueue = new Map<string, TicketSummary[]>();
  private listeners = new Set<Listener>();

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: StoreEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  setQueue(queueKey: string, tickets: TicketSummary[]): void {
    this.ticketsByQueue.set(queueKey, tickets);
    this.emit({ type: 'tickets.set', queueKey, tickets });
  }

  getQueue(queueKey: string): TicketSummary[] {
    return this.ticketsByQueue.get(queueKey) ?? [];
  }

  /** Mark a ticket as stale/changed so views can refetch. */
  applyTicketChanged(payload: { ticket_id: string; number?: number; status?: string }): void {
    let touched = false;
    for (const [queueKey, tickets] of this.ticketsByQueue) {
      const next = tickets.map((t) => {
        if (t.id !== payload.ticket_id) return t;
        touched = true;
        return {
          ...t,
          status: payload.status ?? t.status,
          updated_at: new Date().toISOString(),
        };
      });
      if (touched) this.ticketsByQueue.set(queueKey, next);
    }
    this.emit({ type: 'ticket.changed', ...payload });
  }

  applyNotification(payload: { id: string; ticket_id: string; notificationType: string }): void {
    this.emit({
      type: 'notification.created',
      id: payload.id,
      ticket_id: payload.ticket_id,
      notificationType: payload.notificationType,
    });
  }

  markReady(): void {
    this.emit({ type: 'ready' });
  }
}
