import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { Api } from '../data/client.ts';
import { unwrap } from '../data/client.ts';
import type { components } from '../data/schema.d.ts';
import { navigate } from '../router.ts';
import { sv } from '../i18n/sv.ts';
import '../components/tk-status-badge.ts';
import '../components/tk-priority-badge.ts';

type CustomerDetail = components['schemas']['CustomerDetail'];

@customElement('tk-customer-view')
export class TkCustomerView extends LitElement {
  @property({ attribute: false }) api: Api | null = null;
  @property({ type: String }) customerId = '';

  @state() private customer: CustomerDetail | null = null;
  @state() private loading = false;
  @state() private error = '';

  static styles = css`
    :host {
      display: block;
    }
    .back {
      border: 0;
      background: transparent;
      color: var(--tk-accent);
      cursor: pointer;
      font: inherit;
      padding: 0;
      margin-bottom: var(--tk-space-3);
    }
    header,
    .tickets {
      background: var(--tk-panel);
      border: 1px solid var(--tk-line);
      border-radius: var(--tk-radius);
      padding: var(--tk-space-4);
    }
    header {
      margin-bottom: var(--tk-space-4);
    }
    h1 {
      margin: 0 0 var(--tk-space-2);
      font-size: 1.4rem;
    }
    .meta {
      color: var(--tk-ink-muted);
      display: grid;
      gap: 0.25rem;
      font-size: 0.95rem;
    }
    h2 {
      margin: 0 0 var(--tk-space-3);
      font-size: 1rem;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      text-align: left;
      padding: 0.55rem 0.35rem;
      border-bottom: 1px solid var(--tk-line);
      font-size: 0.95rem;
    }
    th {
      color: var(--tk-ink-muted);
      font-weight: 500;
      font-size: 0.8rem;
    }
    button.link {
      border: 0;
      background: transparent;
      color: var(--tk-accent);
      cursor: pointer;
      font: inherit;
      padding: 0;
      font-weight: 600;
    }
    .empty,
    .error {
      margin: 0;
    }
    .error {
      color: var(--tk-danger);
    }
  `;

  override updated(changed: Map<string, unknown>): void {
    if (changed.has('api') || changed.has('customerId')) {
      void this.load();
    }
  }

  private async load(): Promise<void> {
    if (!this.api || !this.customerId) return;
    this.loading = true;
    this.error = '';
    try {
      this.customer = await unwrap(
        this.api.GET('/customers/{id}', {
          params: { path: { id: this.customerId } },
        }),
      );
    } catch (err) {
      const problem = err as { title?: string; detail?: string; message?: string };
      this.error = problem.detail ?? problem.title ?? problem.message ?? String(err);
      this.customer = null;
    } finally {
      this.loading = false;
    }
  }

  override render() {
    if (this.loading && !this.customer) {
      return html`<p>${sv.customer.loading}</p>`;
    }
    if (!this.customer) {
      return html`<p class="error">${this.error || sv.customer.notFound}</p>`;
    }
    const c = this.customer;
    const tickets = c.tickets ?? [];
    return html`
      <button class="back" type="button" @click=${() => history.back()}>← ${sv.ticket.back}</button>
      <header>
        <h1>${c.name}</h1>
        <div class="meta">
          ${c.email ? html`<div>${c.email}</div>` : null}
          ${c.phone ? html`<div>${c.phone}</div>` : null}
          <div>${sv.customer.externalRef}: ${c.external_ref}</div>
          <div>${c.id}</div>
        </div>
      </header>
      <section class="tickets">
        <h2>${sv.customer.tickets}</h2>
        ${tickets.length === 0
          ? html`<p class="empty">${sv.customer.noTickets}</p>`
          : html`
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>${sv.newTicket.subject}</th>
                    <th>${sv.list.status}</th>
                    <th>${sv.list.priority}</th>
                    <th>${sv.customer.updated}</th>
                  </tr>
                </thead>
                <tbody>
                  ${tickets.map(
                    (t) => html`
                      <tr>
                        <td>
                          <button class="link" type="button" @click=${() => navigate(`/tickets/${t.number}`)}>
                            ${t.number}
                          </button>
                        </td>
                        <td>${t.subject}</td>
                        <td><tk-status-badge status=${t.status}></tk-status-badge></td>
                        <td><tk-priority-badge priority=${t.priority}></tk-priority-badge></td>
                        <td>${new Date(t.updated_at).toLocaleString('sv-SE')}</td>
                      </tr>
                    `,
                  )}
                </tbody>
              </table>
            `}
      </section>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-customer-view': TkCustomerView;
  }
}
