import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { TicketSummary } from '../data/store.ts';
import { navigate } from '../router.ts';
import './tk-status-badge.ts';
import './tk-priority-badge.ts';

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
      min-height: 2.75rem;
      cursor: pointer;
      display: grid;
      grid-template-columns: 4.5rem 1fr auto;
      gap: var(--tk-space-3);
      align-items: baseline;
      font: inherit;
      color: inherit;
    }
    @media (max-width: 800px) {
      button {
        grid-template-columns: 3.5rem minmax(0, 1fr);
        gap: var(--tk-space-2);
        padding: 0.85rem 0.75rem;
      }
      .right {
        display: none;
      }
      .subject {
        overflow-wrap: anywhere;
      }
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
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem;
      align-items: center;
    }
    .right {
      text-align: right;
      font-size: 0.8rem;
      color: var(--tk-ink-muted);
      white-space: nowrap;
    }
  `;

  private open(): void {
    navigate(`/tickets/${this.ticket.number}`);
  }

  override render() {
    const t = this.ticket;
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
            <span>${t.customer_name || t.customer_id}</span>
            <tk-status-badge status=${t.status}></tk-status-badge>
            <tk-priority-badge priority=${t.priority}></tk-priority-badge>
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
