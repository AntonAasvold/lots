/**
 * Agent SSE subscription (WRK-04 / F3-02).
 */
import type { Session } from '../auth.ts';
import type { TicketStore } from './store.ts';

export type SseHandle = {
  close(): void;
};

export function subscribeAgentStream(opts: {
  baseUrl: string;
  session: Session;
  store: TicketStore;
  onError?: (err: unknown) => void;
}): SseHandle {
  const controller = new AbortController();
  void (async () => {
    try {
      const token = await opts.session.token();
      if (!token) return;
      const res = await fetch(`${opts.baseUrl}/agent/v1/stream`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        throw new Error(`SSE failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let eventName = 'message';

      while (!controller.signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n');
        buffer = parts.pop() ?? '';
        for (const line of parts) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
            continue;
          }
          if (line.startsWith('data:')) {
            const data = line.slice(5).trim();
            handleEvent(eventName, data, opts.store);
            eventName = 'message';
            continue;
          }
          if (line === '') {
            eventName = 'message';
          }
        }
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      opts.onError?.(err);
    }
  })();

  return {
    close() {
      controller.abort();
    },
  };
}

function handleEvent(eventName: string, data: string, store: TicketStore): void {
  if (eventName === 'ready' || eventName === 'ping') {
    if (eventName === 'ready') store.markReady();
    return;
  }
  try {
    const payload = JSON.parse(data) as Record<string, unknown>;
    if (eventName === 'ticket.changed' && typeof payload.ticket_id === 'string') {
      store.applyTicketChanged({
        ticket_id: payload.ticket_id,
        number: typeof payload.number === 'number' ? payload.number : undefined,
        status: typeof payload.status === 'string' ? payload.status : undefined,
      });
      return;
    }
    if (
      eventName === 'notification.created' &&
      typeof payload.id === 'string' &&
      typeof payload.ticket_id === 'string' &&
      typeof payload.type === 'string'
    ) {
      store.applyNotification({
        id: payload.id,
        ticket_id: payload.ticket_id,
        notificationType: payload.type,
      });
    }
  } catch {
    // ignore malformed SSE payloads
  }
}
