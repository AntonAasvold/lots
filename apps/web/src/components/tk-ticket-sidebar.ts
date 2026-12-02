import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import '@awesome.me/webawesome/dist/components/input/input.js';
import '@awesome.me/webawesome/dist/components/option/option.js';
import '@awesome.me/webawesome/dist/components/select/select.js';
import type { components } from '../data/schema.d.ts';
import { sv } from '../i18n/sv.ts';
import { TICKET_STATUSES } from '../status-cycle.ts';
import './tk-attachment-list.ts';
import './tk-timeline.ts';

type TicketDetail = components['schemas']['TicketDetail'];
type TicketEvent = components['schemas']['TicketEvent'];

const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;

type AgentSummary = components['schemas']['AgentSummary'];
type Group = components['schemas']['Group'];

@customElement('tk-ticket-sidebar')
export class TkTicketSidebar extends LitElement {
  @property({ attribute: false }) ticket: TicketDetail | null = null;
  @property({ attribute: false }) events: TicketEvent[] = [];
  @property({ attribute: false }) agents: AgentSummary[] = [];
  @property({ attribute: false }) groups: Group[] = [];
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
    .row {
      display: grid;
      gap: var(--tk-space-3);
      margin-top: 0.75rem;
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
    this.renderRoot.querySelector<HTMLElement>('wa-select[name="status"]')?.focus();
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
    const raw = (event.target as HTMLInputElement).value ?? '';
    const tags = raw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    this.patch({ tags });
  }

  private onAssignee(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.patch({ assignee_id: value ? value : null });
  }

  private onGroup(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    // TCK-05: clearing assignee avoids an agent outside the new group.
    this.patch({ group_id: value ? value : null, assignee_id: null });
  }

  override render() {
    const t = this.ticket;
    if (!t) return html``;
    const assigneeOptions = [...this.agents];
    if (t.assignee_id && !assigneeOptions.some((a) => a.id === t.assignee_id)) {
      assigneeOptions.unshift({
        id: t.assignee_id,
        display_name: t.assignee_id,
        email: 'unknown@example.com',
        role: 'agent',
        active: true,
      });
    }
    const groupOptions = [...this.groups];
    if (t.group_id && !groupOptions.some((g) => g.id === t.group_id)) {
      groupOptions.unshift({
        id: t.group_id,
        name: t.group_id,
        active: true,
      });
    }
    return html`
      <div class="panel">
        <div>
          <h2>${sv.ticket.details}</h2>
          <div class="row">
            <wa-select
              name="status"
              label=${sv.list.status}
              value=${t.status}
              ?disabled=${this.saving}
              @change=${this.onStatus}
            >
              ${TICKET_STATUSES.map(
                (s) => html`<wa-option value=${s}>${sv.status[s]}</wa-option>`,
              )}
            </wa-select>
            <wa-select
              label=${sv.list.priority}
              value=${t.priority}
              ?disabled=${this.saving}
              @change=${this.onPriority}
            >
              ${PRIORITIES.map(
                (p) => html`<wa-option value=${p}>${sv.priority[p]}</wa-option>`,
              )}
            </wa-select>
            <wa-select
              label=${sv.ticket.group}
              value=${t.group_id ?? ''}
              ?disabled=${this.saving || groupOptions.length === 0}
              @change=${this.onGroup}
            >
              <wa-option value="">${sv.ticket.noGroup}</wa-option>
              ${groupOptions.map(
                (g) => html`<wa-option value=${g.id}>${g.name}</wa-option>`,
              )}
            </wa-select>
            <wa-select
              label=${sv.ticket.assignee}
              value=${t.assignee_id ?? ''}
              ?disabled=${this.saving || !t.group_id}
              @change=${this.onAssignee}
            >
              <wa-option value="">${sv.ticket.unassigned}</wa-option>
              ${assigneeOptions.map(
                (a) => html`<wa-option value=${a.id}>${a.display_name}</wa-option>`,
              )}
            </wa-select>
            <wa-input
              label=${sv.ticket.tags}
              .value=${(t.tags ?? []).join(', ')}
              ?disabled=${this.saving}
              placeholder="tag1, tag2"
              @change=${this.onTags}
            ></wa-input>
          </div>
        </div>

        <dl class="meta">
          <div>
            <dt>${sv.ticket.customer}</dt>
            <dd>
              <a
                href=${`/customers/${t.customer_id}`}
                @click=${(e: Event) => {
                  e.preventDefault();
                  this.dispatchEvent(
                    new CustomEvent('tk-open-customer', {
                      detail: { id: t.customer_id },
                      bubbles: true,
                      composed: true,
                    }),
                  );
                }}
                >${t.customer_name || t.customer_id}</a
              >
            </dd>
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
