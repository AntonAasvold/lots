import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import '@awesome.me/webawesome/dist/components/button/button.js';
import '@awesome.me/webawesome/dist/components/callout/callout.js';
import '@awesome.me/webawesome/dist/components/icon/icon.js';
import '@awesome.me/webawesome/dist/components/spinner/spinner.js';
import type { Api } from '../data/client.ts';
import { unwrap } from '../data/client.ts';
import type { TicketStore } from '../data/store.ts';
import type { components } from '../data/schema.d.ts';
import { isTypingTarget } from '../keyboard.ts';
import { navigate } from '../router.ts';
import { nextStatus } from '../status-cycle.ts';
import { sv } from '../i18n/sv.ts';
import './tk-message-thread.ts';
import './tk-composer.ts';
import './tk-ticket-sidebar.ts';
import './tk-status-badge.ts';
import './tk-priority-badge.ts';
import type { TkComposer } from './tk-composer.ts';
import type { TkTicketSidebar } from './tk-ticket-sidebar.ts';

type TicketDetail = components['schemas']['TicketDetail'];
type TicketEvent = components['schemas']['TicketEvent'];

@customElement('tk-ticket-view')
export class TkTicketView extends LitElement {
  @property({ attribute: false }) api: Api | null = null;
  @property({ attribute: false }) store: TicketStore | null = null;
  @property({ type: Number }) number = 0;
  @property({ type: String }) agentId = '';
  @property({ attribute: false }) groups: components['schemas']['Group'][] = [];

  @state() private ticket: TicketDetail | null = null;
  @state() private events: TicketEvent[] = [];
  @state() private agents: components['schemas']['AgentSummary'][] = [];
  @state() private loading = false;
  @state() private saving = false;
  @state() private sending = false;
  @state() private error = '';
  @state() private detailsOpen = false;

  private unsubscribe: (() => void) | null = null;
  private reloadTimer: ReturnType<typeof setTimeout> | null = null;

  static styles = css`
    :host {
      display: block;
    }
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(16rem, 20rem);
      grid-template-areas:
        'header side'
        'thread side';
      gap: var(--tk-space-4);
      align-items: start;
    }
    .header-block {
      grid-area: header;
      display: grid;
      gap: var(--tk-space-3);
      min-width: 0;
    }
    .thread-block {
      grid-area: thread;
      display: grid;
      gap: var(--tk-space-4);
      min-width: 0;
    }
    .side {
      grid-area: side;
      min-width: 0;
    }
    header {
      background: var(--tk-panel);
      border: 1px solid var(--tk-line);
      border-radius: var(--tk-radius);
      padding: var(--tk-space-4);
    }
    .top {
      display: flex;
      flex-wrap: wrap;
      gap: var(--tk-space-2);
      align-items: center;
      margin-bottom: var(--tk-space-2);
    }
    .num {
      font-family: var(--tk-font-mono);
      color: var(--tk-ink-muted);
    }
    h1 {
      margin: 0;
      font-size: 1.35rem;
      flex: 1;
      min-width: 12rem;
    }
    .desc {
      margin: var(--tk-space-3) 0 0;
      color: var(--tk-ink-muted);
      white-space: pre-wrap;
    }
    .hint {
      color: var(--tk-ink-muted);
      font-size: 0.85rem;
    }
    .back {
      margin-bottom: var(--tk-space-3);
    }
    .state {
      display: flex;
      align-items: center;
      gap: var(--tk-space-2);
      color: var(--tk-ink-muted);
    }
    .details-toggle {
      display: none;
      width: 100%;
    }
    @media (max-width: 960px) {
      .layout {
        grid-template-columns: 1fr;
        grid-template-areas:
          'header'
          'thread';
      }
      .layout.show-details {
        grid-template-areas:
          'header'
          'side'
          'thread';
      }
      h1 {
        font-size: 1.15rem;
        min-width: 0;
      }
      .hint {
        display: none;
      }
      .details-toggle {
        display: inline-flex;
      }
      .side {
        display: none;
      }
      .layout.show-details .side {
        display: block;
      }
    }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('keydown', this.onKeyDown);
  }

  override disconnectedCallback(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.unsubscribe?.();
    if (this.reloadTimer) clearTimeout(this.reloadTimer);
    super.disconnectedCallback();
  }

  override updated(changed: Map<string, unknown>): void {
    if (changed.has('api') || changed.has('number')) {
      void this.load();
    }
    if (changed.has('store')) {
      this.unsubscribe?.();
      this.unsubscribe =
        this.store?.subscribe((event) => {
          if (event.type === 'ticket.changed' && this.ticket && event.ticket_id === this.ticket.id) {
            this.scheduleReload();
          }
        }) ?? null;
    }
  }

  private scheduleReload(): void {
    if (this.reloadTimer) clearTimeout(this.reloadTimer);
    this.reloadTimer = setTimeout(() => void this.load(), 150);
  }

  private async load(): Promise<void> {
    if (!this.api || !Number.isFinite(this.number) || this.number <= 0) return;
    this.loading = true;
    this.error = '';
    try {
      const [ticket, eventsPage] = await Promise.all([
        unwrap(this.api.GET('/tickets/{number}', { params: { path: { number: this.number } } })),
        unwrap(
          this.api.GET('/tickets/{number}/events', {
            params: { path: { number: this.number }, query: { limit: 50 } },
          }),
        ),
      ]);
      this.ticket = ticket;
      this.events = eventsPage.data ?? [];
      await this.loadAgents(ticket.group_id ?? null);
    } catch (err) {
      const problem = err as { title?: string; detail?: string; message?: string };
      this.error = problem.detail ?? problem.title ?? problem.message ?? String(err);
      this.ticket = null;
      this.agents = [];
    } finally {
      this.loading = false;
    }
  }

  private async loadAgents(groupId: string | null): Promise<void> {
    if (!this.api || !groupId) {
      this.agents = [];
      return;
    }
    try {
      const page = await unwrap(
        this.api.GET('/agents', {
          params: { query: { group_id: groupId, limit: 100 } },
        }),
      );
      this.agents = page.data ?? [];
    } catch {
      this.agents = [];
    }
  }

  private composer(): TkComposer | null {
    return this.renderRoot.querySelector('tk-composer');
  }

  private sidebar(): TkTicketSidebar | null {
    return this.renderRoot.querySelector('tk-ticket-sidebar');
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    // WA form controls retarget events to the host; skip shortcuts while typing.
    if (isTypingTarget(event.target, event) && !(event.ctrlKey || event.metaKey)) return;
    if (event.key === 'r' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      this.composer()?.setInternal(false);
      return;
    }
    if (event.key === 'i' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      this.composer()?.setInternal(true);
      return;
    }
    if (event.key === 'a' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      void this.assignToMe();
      return;
    }
    if (event.key === 's' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      if (event.shiftKey) {
        this.sidebar()?.focusStatus();
        return;
      }
      void this.cycleStatus();
    }
  };

  private async assignToMe(): Promise<void> {
    if (!this.api || !this.ticket || !this.agentId) return;
    await this.patch({ assignee_id: this.agentId });
  }

  private async cycleStatus(): Promise<void> {
    if (!this.ticket) return;
    const next = nextStatus(this.ticket.status);
    if (!next) return;
    await this.patch({ status: next });
  }

  private async patch(body: components['schemas']['PatchTicketRequest']): Promise<void> {
    if (!this.api || !this.ticket) return;
    this.saving = true;
    this.error = '';
    try {
      this.ticket = await unwrap(
        this.api.PATCH('/tickets/{number}', {
          params: { path: { number: this.ticket.number } },
          body,
        }),
      );
      const eventsPage = await unwrap(
        this.api.GET('/tickets/{number}/events', {
          params: { path: { number: this.ticket.number }, query: { limit: 50 } },
        }),
      );
      this.events = eventsPage.data ?? [];
      this.store?.applyTicketChanged({
        ticket_id: this.ticket.id,
        number: this.ticket.number,
        status: this.ticket.status,
      });
      if (body.group_id !== undefined) {
        await this.loadAgents(this.ticket.group_id ?? null);
      }
    } catch (err) {
      const problem = err as { title?: string; detail?: string; message?: string };
      this.error = problem.detail ?? problem.title ?? problem.message ?? String(err);
    } finally {
      this.saving = false;
    }
  }

  private async onSend(event: Event): Promise<void> {
    const detail = (event as CustomEvent<{ body: string; internal: boolean }>).detail;
    if (!this.api || !this.ticket) return;
    this.sending = true;
    this.error = '';
    try {
      await unwrap(
        this.api.POST('/tickets/{number}/messages', {
          params: {
            path: { number: this.ticket.number },
            header: { 'Idempotency-Key': crypto.randomUUID() },
          },
          body: { body: detail.body, internal: detail.internal },
        }),
      );
      this.composer()?.clear();
      await this.load();
    } catch (err) {
      const problem = err as { title?: string; detail?: string; message?: string };
      this.error = problem.detail ?? problem.title ?? problem.message ?? String(err);
    } finally {
      this.sending = false;
    }
  }

  private onOpenCustomer(event: Event): void {
    const id = (event as CustomEvent<{ id: string }>).detail.id;
    navigate(`/customers/${id}`);
  }

  override render() {
    if (this.loading && !this.ticket) {
      return html`<p class="state"><wa-spinner></wa-spinner>${sv.ticket.loading}</p>`;
    }
    if (!this.ticket) {
      return html`<wa-callout variant="danger">${this.error || sv.ticket.notFound}</wa-callout>`;
    }
    const t = this.ticket;
    return html`
      <wa-button
        class="back"
        variant="neutral"
        appearance="plain"
        @click=${() => history.back()}
      >
        <wa-icon slot="start" name="arrow-left" aria-hidden="true"></wa-icon>
        ${sv.ticket.back}
      </wa-button>
      <div class="layout ${this.detailsOpen ? 'show-details' : ''}">
        <div class="header-block">
          <header>
            <div class="top">
              <span class="num">#${t.number}</span>
              <h1>${t.subject}</h1>
              <tk-status-badge status=${t.status}></tk-status-badge>
              <tk-priority-badge priority=${t.priority}></tk-priority-badge>
            </div>
            <p class="hint">${sv.ticket.keyboardHint}</p>
            ${t.description ? html`<p class="desc">${t.description}</p>` : nothing}
            ${this.error
              ? html`<wa-callout variant="danger">${this.error}</wa-callout>`
              : nothing}
          </header>
          <wa-button
            class="details-toggle"
            variant="neutral"
            appearance="outlined"
            @click=${() => {
              this.detailsOpen = !this.detailsOpen;
            }}
          >
            ${this.detailsOpen ? sv.ticket.hideDetails : sv.ticket.showDetails}
          </wa-button>
        </div>
        <div class="thread-block">
          <tk-message-thread .messages=${t.messages ?? []}></tk-message-thread>
          <tk-composer
            .busy=${this.sending}
            @tk-send=${(e: Event) => void this.onSend(e)}
          ></tk-composer>
        </div>
        <div class="side">
          <tk-ticket-sidebar
            .ticket=${t}
            .events=${this.events}
            .agents=${this.agents}
            .groups=${this.groups}
            .saving=${this.saving}
            @tk-patch=${(e: Event) =>
              void this.patch(
                (e as CustomEvent<components['schemas']['PatchTicketRequest']>).detail,
              )}
            @tk-open-customer=${this.onOpenCustomer}
          ></tk-ticket-sidebar>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-ticket-view': TkTicketView;
  }
}
