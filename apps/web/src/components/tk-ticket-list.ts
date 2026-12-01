import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { TicketSummary } from '../data/store.ts';
import { sv } from '../i18n/sv.ts';
import './tk-ticket-row.ts';

@customElement('tk-ticket-list')
export class TkTicketList extends LitElement {
  @property({ attribute: false }) tickets: TicketSummary[] = [];
  @property({ type: Number }) selectedIndex = -1;
  @property({ type: Boolean }) loading = false;

  static styles = css`
    :host {
      display: block;
      background: var(--tk-panel);
      border: 1px solid var(--tk-line);
      border-radius: var(--tk-radius);
      overflow: hidden;
    }
    .empty,
    .loading {
      padding: var(--tk-space-5);
      color: var(--tk-ink-muted);
      margin: 0;
    }
  `;

  override render() {
    if (this.loading && this.tickets.length === 0) {
      return html`<p class="loading">${sv.list.loading}</p>`;
    }
    if (this.tickets.length === 0) {
      return html`<p class="empty">${sv.list.empty}</p>`;
    }
    return html`
      ${this.tickets.map(
        (ticket, index) => html`
          <tk-ticket-row
            .ticket=${ticket}
            ?selected=${index === this.selectedIndex}
          ></tk-ticket-row>
        `,
      )}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-ticket-list': TkTicketList;
  }
}
