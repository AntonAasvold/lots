import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { components } from '../data/schema.d.ts';
import { sv } from '../i18n/sv.ts';

type TicketEvent = components['schemas']['TicketEvent'];

@customElement('tk-timeline')
export class TkTimeline extends LitElement {
  @property({ attribute: false }) events: TicketEvent[] = [];

  static styles = css`
    :host {
      display: block;
    }
    h3 {
      margin: 0 0 var(--tk-space-2);
      font-size: 0.85rem;
      color: var(--tk-ink-muted);
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    ol {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: var(--tk-space-2);
    }
    li {
      border-left: 2px solid var(--tk-line);
      padding-left: var(--tk-space-3);
    }
    .type {
      font-weight: 600;
      font-size: 0.9rem;
    }
    .meta {
      color: var(--tk-ink-muted);
      font-size: 0.8rem;
    }
    .empty {
      color: var(--tk-ink-muted);
      margin: 0;
      font-size: 0.9rem;
    }
  `;

  override render() {
    return html`
      <h3>${sv.ticket.timeline}</h3>
      ${this.events.length === 0
        ? html`<p class="empty">${sv.ticket.noEvents}</p>`
        : html`
            <ol>
              ${this.events.map(
                (e) => html`
                  <li>
                    <div class="type">${e.type}</div>
                    <div class="meta">
                      ${e.actor_type}${e.actor_id ? ` · ${e.actor_id}` : ''} ·
                      ${new Date(e.created_at).toLocaleString('sv-SE')}
                    </div>
                  </li>
                `,
              )}
            </ol>
          `}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-timeline': TkTimeline;
  }
}
