import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { components } from '../data/schema.d.ts';
import { sv } from '../i18n/sv.ts';
import { TICKET_STATUSES } from '../status-cycle.ts';
import './tk-status-badge.ts';
import './tk-priority-badge.ts';
import './tk-attachment-list.ts';
import './tk-timeline.ts';

type TicketDetail = components['schemas']['TicketDetail'];
type TicketEvent = components['schemas']['TicketEvent'];

const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;

@customElement('tk-ticket-sidebar')
export class TkTicketSidebar extends LitElement {
  @property({ attribute: false }) ticket: TicketDetail | null = null;
  @property({ attribute: false }) events: TicketEvent[] = [];
  @property({ type: Boolean }) saving = false;

  static styles = css`
    :host {
      display: block;
    }
    .panel {
      display: grid;
      gap: var(--tk-space-4);
      background: var(--tk-panel);
      border: 1px solid var(--tk-line);
      border-radius: var(--tk-radius);
      padding: var(--tk-space-4);
    }
    h2 {
      margin: 0;
      font-size: 0.85rem;
      color: var(--tk-ink-muted);
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    label {
      display: grid;
      gap: 0.3rem;
      font-size: 0.85rem;
    }
    select,
    input {
      border: 1px solid var(--tk-line);
      border-radius: var(--tk-radius);
      padding: 0.4rem 0.5rem;
      font: inherit;
      background: var(--tk-paper);
    }
    .row {
      display: grid;
      gap: var(--tk-space-3);
    }
    .meta {
      display: grid;
      gap: 0.35rem;
      font-size: 0.9rem;
    }
    .meta dt {
      color: var(--tk-ink-muted);
      font-size: 0.75rem;
    }
    .meta dd {
      margin: 0;
    }
    a {
      color: var(--tk-accent);
    }
  `;

  focusStatus(): void {
    this.renderRoot.querySelector<HTMLSelectElement>('select[name="status"]')?.focus();
  }

  private patch(partial: components['schemas']['PatchTicketRequest']): void {
    this.dispatchEvent(
      new CustomEvent('tk-patch', {
        detail: partial,
        bubbles: true,
        composed: true,
      }),
    );
  }

  private onStatus(event: Event): void {
    const status = (event.target as HTMLSelectElement).value as components['schemas']['TicketStatus'];
    this.patch({ status });
  }

  private onPriority(event: Event): void {
    const priority = (event.target as HTMLSelectElement)
      .value as components['schemas']['TicketPriority'];
    this.patch({ priority });
  }

  private onTags(event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    const tags = raw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    this.patch({ tags });
  }

  override render() {
    const t = this.ticket;
    if (!t) return html``;
    return html`
      <div class="panel">
        <div>
          <h2>${sv.ticket.details}</h2>
          <div class="row" style="margin-top: 0.75rem">
            <label>
              ${sv.list.status}
              <select name="status" ?disabled=${this.saving} @change=${this.onStatus}>
                ${TICKET_STATUSES.map(
                  (s) => html`
                    <option value=${s} ?selected=${t.status === s}>${sv.status[s]}</option>
                  `,
                )}
              </select>
            </label>
            <label>
              ${sv.list.priority}
              <select ?disabled=${this.saving} @change=${this.onPriority}>
                ${PRIORITIES.map(
                  (p) => html`
                    <option value=${p} ?selected=${t.priority === p}>${sv.priority[p]}</option>
                  `,
                )}
              </select>
            </label>
            <label>
              ${sv.ticket.tags}
              <input
                type="text"
                .value=${(t.tags ?? []).join(', ')}
                ?disabled=${this.saving}
                @change=${this.onTags}
                placeholder="tag1, tag2"
              />
            </label>
          </div>
        </div>

        <dl class="meta">
          <div>
            <dt>${sv.ticket.customer}</dt>
            <dd>
              <a href=${`/customers/${t.customer_id}`} @click=${(e: Event) => {
                e.preventDefault();
                this.dispatchEvent(
                  new CustomEvent('tk-open-customer', {
                    detail: { id: t.customer_id },
                    bubbles: true,
                    composed: true,
                  }),
                );
              }}>${t.customer_name || t.customer_id}</a>
            </dd>
          </div>
          <div>
            <dt>${sv.ticket.assignee}</dt>
            <dd>${t.assignee_id ?? sv.ticket.unassigned}</dd>
          </div>
          <div>
            <dt>${sv.ticket.group}</dt>
            <dd>${t.group_id ?? '—'}</dd>
          </div>
          <div>
            <dt>${sv.ticket.source}</dt>
            <dd>${t.source ?? '—'}</dd>
          </div>
        </dl>

        <tk-attachment-list .attachments=${t.attachments ?? []}></tk-attachment-list>
        <tk-timeline .events=${this.events}></tk-timeline>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-ticket-sidebar': TkTicketSidebar;
  }
}
