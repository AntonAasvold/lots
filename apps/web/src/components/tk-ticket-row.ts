import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { TicketSummary } from '../data/store.ts';
import { sv } from '../i18n/sv.ts';
import { navigate } from '../router.ts';

@customElement('tk-ticket-row')
export class TkTicketRow extends LitElement {
  @property({ attribute: false }) ticket!: TicketSummary;
  @property({ type: Boolean, reflect: true }) selected = false;

  static styles = css`
    :host {
      display: block;
      border-bottom: 1px solid var(--tk-line);
    }
    :host([selected]) button {
      background: var(--tk-accent-soft);
    }
    button {
      width: 100%;
      border: 0;
      background: transparent;
      text-align: left;
      padding: 0.7rem 0.85rem;
      cursor: pointer;
      display: grid;
      grid-template-columns: 4.5rem 1fr auto;
      gap: var(--tk-space-3);
      align-items: baseline;
      font: inherit;
      color: inherit;
    }
    button:hover {
      background: color-mix(in srgb, var(--tk-accent-soft) 55%, white);
    }
    .num {
      font-family: var(--tk-font-mono);
      font-size: 0.85rem;
      color: var(--tk-ink-muted);
    }
    .subject {
      font-weight: 600;
      margin: 0 0 0.15rem;
    }
    .meta {
      margin: 0;
      color: var(--tk-ink-muted);
      font-size: 0.85rem;
    }
    .right {
      text-align: right;
      font-size: 0.8rem;
      color: var(--tk-ink-muted);
      white-space: nowrap;
    }
    .badge {
      display: inline-block;
      margin-left: 0.35rem;
      padding: 0.1rem 0.4rem;
      border-radius: var(--tk-radius);
      background: var(--tk-paper);
      border: 1px solid var(--tk-line);
      font-size: 0.75rem;
    }
    .badge.high,
    .badge.urgent {
      border-color: var(--tk-danger);
      color: var(--tk-danger);
    }
  `;

  private open(): void {
    navigate(`/tickets/${this.ticket.number}`);
  }

  override render() {
    const t = this.ticket;
    const statusLabel = sv.status[t.status as keyof typeof sv.status] ?? t.status;
    const priorityLabel = sv.priority[t.priority as keyof typeof sv.priority] ?? t.priority;
    const updated = new Date(t.updated_at).toLocaleString('sv-SE', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    return html`
      <button type="button" @click=${this.open} aria-current=${this.selected ? 'true' : 'false'}>
        <span class="num">#${t.number}</span>
        <span>
          <p class="subject">${t.subject}</p>
          <p class="meta">
            ${t.customer_name || t.customer_id}
            <span class="badge">${statusLabel}</span>
            <span class="badge ${t.priority}">${priorityLabel}</span>
          </p>
        </span>
        <span class="right">${updated}</span>
      </button>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-ticket-row': TkTicketRow;
  }
}
