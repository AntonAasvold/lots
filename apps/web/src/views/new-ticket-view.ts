import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import '@awesome.me/webawesome/dist/components/button/button.js';
import '@awesome.me/webawesome/dist/components/callout/callout.js';
import '@awesome.me/webawesome/dist/components/card/card.js';
import '@awesome.me/webawesome/dist/components/input/input.js';
import '@awesome.me/webawesome/dist/components/option/option.js';
import '@awesome.me/webawesome/dist/components/select/select.js';
import '@awesome.me/webawesome/dist/components/textarea/textarea.js';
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
    }
    .actions {
      display: flex;
      gap: var(--tk-space-2);
      flex-wrap: wrap;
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
      <wa-card>
        <form @submit=${(e: Event) => void this.onSubmit(e)}>
          <tk-customer-picker .api=${this.api} @tk-customer=${this.onCustomer}></tk-customer-picker>

          <wa-input
            label=${sv.newTicket.subject}
            required
            .value=${this.subject}
            @input=${(e: Event) => (this.subject = (e.target as HTMLInputElement).value ?? '')}
          ></wa-input>

          <wa-textarea
            label=${sv.newTicket.description}
            rows="5"
            resize="vertical"
            .value=${this.description}
            @input=${(e: Event) =>
              (this.description = (e.target as HTMLTextAreaElement).value ?? '')}
          ></wa-textarea>

          <wa-select
            label=${sv.list.priority}
            value=${this.priority}
            @change=${(e: Event) =>
              (this.priority = (e.target as HTMLSelectElement)
                .value as components['schemas']['TicketPriority'])}
          >
            ${(['low', 'normal', 'high', 'urgent'] as const).map(
              (p) => html`<wa-option value=${p}>${sv.priority[p]}</wa-option>`,
            )}
          </wa-select>

          <wa-select
            name="group"
            label=${sv.ticket.group}
            value=${this.groupId}
            @change=${(e: Event) => (this.groupId = (e.target as HTMLSelectElement).value ?? '')}
          >
            <wa-option value="">${sv.newTicket.noGroup}</wa-option>
            ${this.groups.map((g) => html`<wa-option value=${g.id}>${g.name}</wa-option>`)}
          </wa-select>

          <wa-input
            label=${sv.ticket.tags}
            .value=${this.tags}
            placeholder="faktura, prio"
            @input=${(e: Event) => (this.tags = (e.target as HTMLInputElement).value ?? '')}
          ></wa-input>

          ${this.error
            ? html`<wa-callout variant="danger">${this.error}</wa-callout>`
            : nothing}

          <div class="actions">
            <wa-button
              type="submit"
              variant="brand"
              ?loading=${this.saving}
              ?disabled=${this.saving || !this.customer || !this.subject.trim()}
            >
              ${this.saving ? sv.newTicket.saving : sv.newTicket.create}
            </wa-button>
            <wa-button
              type="button"
              variant="neutral"
              appearance="outlined"
              @click=${() => history.back()}
            >
              ${sv.newTicket.cancel}
            </wa-button>
          </div>
        </form>
      </wa-card>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-new-ticket-view': TkNewTicketView;
  }
}
