import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { Api } from '../data/client.ts';
import { unwrap } from '../data/client.ts';
import type { components } from '../data/schema.d.ts';
import { navigate } from '../router.ts';
import { sv } from '../i18n/sv.ts';
import '../components/tk-customer-picker.ts';
import type { CustomerChoice } from '../components/tk-customer-picker.ts';

type Group = components['schemas']['Group'];

@customElement('tk-new-ticket-view')
export class TkNewTicketView extends LitElement {
  @property({ attribute: false }) api: Api | null = null;
  @property({ attribute: false }) groups: Group[] = [];

  @state() private subject = '';
  @state() private description = '';
  @state() private priority: components['schemas']['TicketPriority'] = 'normal';
  @state() private groupId = '';
  @state() private tags = '';
  @state() private customer: CustomerChoice | null = null;
  @state() private saving = false;
  @state() private error = '';

  static styles = css`
    :host {
      display: block;
      max-width: 40rem;
    }
    h1 {
      margin: 0 0 var(--tk-space-4);
      font-size: 1.4rem;
    }
    form {
      display: grid;
      gap: var(--tk-space-4);
      background: var(--tk-panel);
      border: 1px solid var(--tk-line);
      border-radius: var(--tk-radius);
      padding: var(--tk-space-5);
    }
    label {
      display: grid;
      gap: 0.35rem;
      font-size: 0.9rem;
    }
    input,
    textarea,
    select {
      border: 1px solid var(--tk-line);
      border-radius: var(--tk-radius);
      padding: 0.5rem 0.65rem;
      font: inherit;
      background: var(--tk-paper);
    }
    textarea {
      min-height: 6rem;
      resize: vertical;
    }
    .actions {
      display: flex;
      gap: var(--tk-space-2);
    }
    button[type='submit'] {
      border: 0;
      border-radius: var(--tk-radius);
      background: var(--tk-accent);
      color: white;
      font-weight: 600;
      padding: 0.55rem 1rem;
      cursor: pointer;
      font: inherit;
    }
    button[type='submit']:disabled {
      opacity: 0.65;
      cursor: wait;
    }
    .secondary {
      border: 1px solid var(--tk-line);
      background: var(--tk-panel);
      border-radius: var(--tk-radius);
      padding: 0.55rem 1rem;
      cursor: pointer;
      font: inherit;
    }
    .error {
      color: var(--tk-danger);
      margin: 0;
    }
  `;

  private onCustomer = (event: Event): void => {
    this.customer = (event as CustomEvent<CustomerChoice | null>).detail;
  };

  private async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.api || !this.customer || !this.subject.trim()) return;
    this.saving = true;
    this.error = '';
    try {
      const customerBody =
        this.customer.mode === 'existing'
          ? {
              id: this.customer.customer.id,
              name: this.customer.customer.name,
              email: this.customer.customer.email ?? undefined,
              phone: this.customer.customer.phone ?? undefined,
            }
          : this.customer.customer;

      const created = await unwrap(
        this.api.POST('/tickets', {
          params: { header: { 'Idempotency-Key': crypto.randomUUID() } },
          body: {
            subject: this.subject.trim(),
            description: this.description.trim() || undefined,
            priority: this.priority,
            group_id: this.groupId || undefined,
            tags: this.tags
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean),
            customer: customerBody,
          },
        }),
      );
      navigate(`/tickets/${created.number}`);
    } catch (err) {
      const problem = err as { title?: string; detail?: string; message?: string };
      this.error = problem.detail ?? problem.title ?? problem.message ?? String(err);
    } finally {
      this.saving = false;
    }
  }

  override render() {
    return html`
      <h1>${sv.newTicket.title}</h1>
      <form @submit=${(e: Event) => void this.onSubmit(e)}>
        <tk-customer-picker .api=${this.api} @tk-customer=${this.onCustomer}></tk-customer-picker>

        <label>
          ${sv.newTicket.subject}
          <input
            required
            .value=${this.subject}
            @input=${(e: Event) => (this.subject = (e.target as HTMLInputElement).value)}
          />
        </label>

        <label>
          ${sv.newTicket.description}
          <textarea
            .value=${this.description}
            @input=${(e: Event) => (this.description = (e.target as HTMLTextAreaElement).value)}
          ></textarea>
        </label>

        <label>
          ${sv.list.priority}
          <select
            .value=${this.priority}
            @change=${(e: Event) =>
              (this.priority = (e.target as HTMLSelectElement)
                .value as components['schemas']['TicketPriority'])}
          >
            ${(['low', 'normal', 'high', 'urgent'] as const).map(
              (p) => html`<option value=${p}>${sv.priority[p]}</option>`,
            )}
          </select>
        </label>

        <label>
          ${sv.ticket.group}
          <select
            .value=${this.groupId}
            @change=${(e: Event) => (this.groupId = (e.target as HTMLSelectElement).value)}
          >
            <option value="">${sv.newTicket.noGroup}</option>
            ${this.groups.map((g) => html`<option value=${g.id}>${g.name}</option>`)}
          </select>
        </label>

        <label>
          ${sv.ticket.tags}
          <input
            .value=${this.tags}
            placeholder="faktura, prio"
            @input=${(e: Event) => (this.tags = (e.target as HTMLInputElement).value)}
          />
        </label>

        ${this.error ? html`<p class="error">${this.error}</p>` : null}

        <div class="actions">
          <button type="submit" ?disabled=${this.saving || !this.customer || !this.subject.trim()}>
            ${this.saving ? sv.newTicket.saving : sv.newTicket.create}
          </button>
          <button class="secondary" type="button" @click=${() => history.back()}>
            ${sv.newTicket.cancel}
          </button>
        </div>
      </form>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-new-ticket-view': TkNewTicketView;
  }
}
