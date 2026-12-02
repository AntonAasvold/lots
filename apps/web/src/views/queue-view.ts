import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import '@awesome.me/webawesome/dist/components/callout/callout.js';
import type { Api } from '../data/client.ts';
import { unwrap } from '../data/client.ts';
import type { TicketStore, TicketSummary } from '../data/store.ts';
import { isTypingTarget, nextIndex, prevIndex } from '../keyboard.ts';
import { navigate } from '../router.ts';
import { sv } from '../i18n/sv.ts';
import '../components/tk-filter-bar.ts';
import '../components/tk-ticket-list.ts';
import type { FilterState } from '../components/tk-filter-bar.ts';

const QUEUE_LABELS: Record<string, string> = {
  mine_open: sv.nav.mineOpen,
  unassigned: sv.nav.unassigned,
  pending_customer: sv.nav.pendingCustomer,
  all_groups: sv.nav.allGroups,
  recently_resolved: sv.nav.recentlyResolved,
};

@customElement('tk-queue-view')
export class TkQueueView extends LitElement {
  @property({ attribute: false }) api: Api | null = null;
  @property({ attribute: false }) store: TicketStore | null = null;
  @property({ type: String }) queue = 'mine_open';
  @property({ type: String }) q = '';

  @state() private tickets: TicketSummary[] = [];
  @state() private loading = false;
  @state() private error = '';
  @state() private selectedIndex = -1;
  @state() private status: string[] = [];
  @state() private priority: string[] = [];

  private unsubscribe: (() => void) | null = null;
  private reloadTimer: ReturnType<typeof setTimeout> | null = null;

  static styles = css`
    :host {
      display: block;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: var(--tk-space-3);
      align-items: baseline;
      margin-bottom: var(--tk-space-4);
    }
    h1 {
      margin: 0;
      font-size: 1.4rem;
    }
    .hint {
      color: var(--tk-ink-muted);
      font-size: 0.85rem;
    }
    tk-filter-bar {
      margin-bottom: var(--tk-space-4);
    }
    wa-callout {
      margin-bottom: var(--tk-space-3);
    }
    @media (max-width: 800px) {
      h1 {
        font-size: 1.2rem;
      }
      .hint {
        display: none;
      }
    }
  `;

  override updated(changed: Map<string, unknown>): void {
    if (
      changed.has('api') ||
      changed.has('queue') ||
      changed.has('q') ||
      changed.has('status') ||
      changed.has('priority')
    ) {
      void this.load();
    }
    if (changed.has('store')) {
      this.unsubscribe?.();
      this.unsubscribe = this.store?.subscribe((event) => {
        if (event.type === 'ticket.changed') {
          this.scheduleReload();
        }
        if (event.type === 'tickets.set' && event.queueKey === this.queueKey()) {
          this.tickets = event.tickets;
        }
      }) ?? null;
    }
  }

  override disconnectedCallback(): void {
    this.unsubscribe?.();
    if (this.reloadTimer) clearTimeout(this.reloadTimer);
    window.removeEventListener('keydown', this.onKeyDown);
    super.disconnectedCallback();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('keydown', this.onKeyDown);
  }

  private queueKey(): string {
    return `${this.queue}|${this.q}|${this.status.join(',')}|${this.priority.join(',')}`;
  }

  private scheduleReload(): void {
    if (this.reloadTimer) clearTimeout(this.reloadTimer);
    this.reloadTimer = setTimeout(() => void this.load(), 150);
  }

  private async load(): Promise<void> {
    if (!this.api) return;
    this.loading = true;
    this.error = '';
    try {
      const page = await unwrap(
        this.api.GET('/tickets', {
          params: {
            query: {
              queue: this.queue as
                | 'mine_open'
                | 'unassigned'
                | 'pending_customer'
                | 'all_groups'
                | 'recently_resolved',
              q: this.q || undefined,
              status: this.status.length
                ? (this.status as Array<
                    'new' | 'open' | 'pending_customer' | 'pending_internal' | 'resolved' | 'closed'
                  >)
                : undefined,
              priority: this.priority.length
                ? (this.priority as Array<'low' | 'normal' | 'high' | 'urgent'>)
                : undefined,
              limit: 50,
            },
          },
        }),
      );
      const tickets = (page.data ?? []).map((t) => ({
        id: t.id,
        number: t.number,
        subject: t.subject,
        status: t.status,
        priority: t.priority,
        group_id: t.group_id,
        assignee_id: t.assignee_id,
        customer_id: t.customer_id,
        customer_name: t.customer_name,
        source: t.source,
        tags: t.tags,
        updated_at: t.updated_at,
        created_at: t.created_at,
      })) satisfies TicketSummary[];
      this.tickets = tickets;
      this.store?.setQueue(this.queueKey(), tickets);
      if (this.selectedIndex >= tickets.length) {
        this.selectedIndex = tickets.length - 1;
      }
    } catch (err) {
      const problem = err as { title?: string; detail?: string; message?: string };
      this.error = problem.detail ?? problem.title ?? problem.message ?? String(err);
    } finally {
      this.loading = false;
    }
  }

  private onFilter = (event: Event): void => {
    const detail = (event as CustomEvent<FilterState>).detail;
    this.status = detail.status;
    this.priority = detail.priority;
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    if (isTypingTarget(event.target, event)) return;
    if (event.key === 'j') {
      event.preventDefault();
      this.selectedIndex = nextIndex(this.selectedIndex, this.tickets.length);
      return;
    }
    if (event.key === 'k') {
      event.preventDefault();
      this.selectedIndex = prevIndex(this.selectedIndex, this.tickets.length);
      return;
    }
    if (event.key === 'Enter' && this.selectedIndex >= 0) {
      const ticket = this.tickets[this.selectedIndex];
      if (ticket) {
        event.preventDefault();
        navigate(`/tickets/${ticket.number}`);
      }
    }
  };

  override render() {
    const title = QUEUE_LABELS[this.queue] ?? this.queue;
    return html`
      <header>
        <h1>${title}</h1>
        <span class="hint">${sv.list.keyboardHint}</span>
      </header>
      <tk-filter-bar
        .status=${this.status}
        .priority=${this.priority}
        @tk-filter=${this.onFilter}
      ></tk-filter-bar>
      ${this.error ? html`<wa-callout variant="danger">${this.error}</wa-callout>` : nothing}
      <tk-ticket-list
        .tickets=${this.tickets}
        .selectedIndex=${this.selectedIndex}
        .loading=${this.loading}
      ></tk-ticket-list>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-queue-view': TkQueueView;
  }
}
