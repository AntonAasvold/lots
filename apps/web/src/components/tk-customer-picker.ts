import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import '@awesome.me/webawesome/dist/components/button/button.js';
import '@awesome.me/webawesome/dist/components/input/input.js';
import '@awesome.me/webawesome/dist/components/spinner/spinner.js';
import type { Api } from '../data/client.ts';
import { unwrap } from '../data/client.ts';
import type { components } from '../data/schema.d.ts';
import { sv } from '../i18n/sv.ts';

type CustomerSummary = components['schemas']['CustomerSummary'];

export type CustomerChoice =
  | { mode: 'existing'; customer: CustomerSummary }
  | {
      mode: 'new';
      customer: { name: string; email?: string; phone?: string };
    };

@customElement('tk-customer-picker')
export class TkCustomerPicker extends LitElement {
  @property({ attribute: false }) api: Api | null = null;
  @state() private q = '';
  @state() private results: CustomerSummary[] = [];
  @state() private selected: CustomerChoice | null = null;
  @state() private searching = false;
  @state() private createName = '';
  @state() private createEmail = '';
  @state() private createPhone = '';
  @state() private showCreate = false;

  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  static styles = css`
    :host {
      display: grid;
      gap: var(--tk-space-3);
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      border: 1px solid var(--tk-line);
      border-radius: var(--tk-radius);
      background: var(--tk-panel);
      max-height: 12rem;
      overflow: auto;
    }
    li wa-button {
      width: 100%;
      --wa-form-control-border-radius: 0;
    }
    .selected {
      padding: 0.6rem 0.75rem;
      border: 1px solid var(--tk-accent);
      border-radius: var(--tk-radius);
      background: var(--tk-accent-soft);
    }
    .actions {
      display: flex;
      gap: var(--tk-space-2);
      flex-wrap: wrap;
      align-items: center;
    }
    .create {
      display: grid;
      gap: var(--tk-space-2);
      padding: var(--tk-space-3);
      border: 1px dashed var(--tk-line);
      border-radius: var(--tk-radius);
    }
    .muted {
      color: var(--tk-ink-muted);
      font-size: 0.85rem;
      margin: 0;
    }
    .result {
      display: grid;
      gap: 0.15rem;
      text-align: left;
    }
  `;

  private emit(choice: CustomerChoice | null): void {
    this.selected = choice;
    this.dispatchEvent(
      new CustomEvent('tk-customer', {
        detail: choice,
        bubbles: true,
        composed: true,
      }),
    );
  }

  private onQuery(event: Event): void {
    this.q = (event.target as HTMLInputElement).value ?? '';
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.search(), 200);
  }

  private async search(): Promise<void> {
    if (!this.api || !this.q.trim()) {
      this.results = [];
      return;
    }
    this.searching = true;
    try {
      const page = await unwrap(
        this.api.GET('/customers', {
          params: { query: { q: this.q.trim(), limit: 20 } },
        }),
      );
      this.results = page.data ?? [];
    } catch {
      this.results = [];
    } finally {
      this.searching = false;
    }
  }

  private pickExisting(customer: CustomerSummary): void {
    this.showCreate = false;
    this.results = [];
    this.q = customer.name;
    this.emit({ mode: 'existing', customer });
  }

  private clear(): void {
    this.q = '';
    this.results = [];
    this.showCreate = false;
    this.emit(null);
  }

  private confirmCreate(): void {
    const name = this.createName.trim();
    if (!name) return;
    this.emit({
      mode: 'new',
      customer: {
        name,
        email: this.createEmail.trim() || undefined,
        phone: this.createPhone.trim() || undefined,
      },
    });
    this.showCreate = false;
    this.q = name;
    this.results = [];
  }

  override disconnectedCallback(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    super.disconnectedCallback();
  }

  override render() {
    return html`
      <wa-input
        type="search"
        label=${sv.customer.searchLabel}
        .value=${this.q}
        placeholder=${sv.customer.searchPlaceholder}
        @input=${this.onQuery}
      ></wa-input>

      ${this.selected
        ? html`
            <div class="selected">
              ${this.selected.mode === 'existing'
                ? html`${this.selected.customer.name}
                    ${this.selected.customer.email
                      ? html` · ${this.selected.customer.email}`
                      : nothing}`
                : html`${sv.customer.newCustomer}: ${this.selected.customer.name}`}
              <div class="actions" style="margin-top: 0.5rem">
                <wa-button size="small" variant="neutral" appearance="outlined" @click=${this.clear}>
                  ${sv.customer.change}
                </wa-button>
              </div>
            </div>
          `
        : nothing}

      ${!this.selected && this.results.length > 0
        ? html`
            <ul>
              ${this.results.map(
                (c) => html`
                  <li>
                    <wa-button
                      variant="neutral"
                      appearance="plain"
                      @click=${() => this.pickExisting(c)}
                    >
                      <span class="result">
                        <strong>${c.name}</strong>
                        ${c.email ? html`<span class="muted">${c.email}</span>` : nothing}
                      </span>
                    </wa-button>
                  </li>
                `,
              )}
            </ul>
          `
        : nothing}

      ${!this.selected
        ? html`
            <div class="actions">
              <wa-button
                size="small"
                variant="neutral"
                appearance="outlined"
                @click=${() => (this.showCreate = !this.showCreate)}
              >
                ${sv.customer.createToggle}
              </wa-button>
              ${this.searching ? html`<wa-spinner style="font-size: 1rem"></wa-spinner>` : nothing}
            </div>
          `
        : nothing}

      ${this.showCreate && !this.selected
        ? html`
            <div class="create">
              <wa-input
                label=${sv.customer.name}
                .value=${this.createName}
                @input=${(e: Event) =>
                  (this.createName = (e.target as HTMLInputElement).value ?? '')}
              ></wa-input>
              <wa-input
                type="email"
                label=${sv.customer.email}
                .value=${this.createEmail}
                @input=${(e: Event) =>
                  (this.createEmail = (e.target as HTMLInputElement).value ?? '')}
              ></wa-input>
              <wa-input
                label=${sv.customer.phone}
                .value=${this.createPhone}
                @input=${(e: Event) =>
                  (this.createPhone = (e.target as HTMLInputElement).value ?? '')}
              ></wa-input>
              <wa-button variant="brand" @click=${this.confirmCreate}>
                ${sv.customer.useNew}
              </wa-button>
            </div>
          `
        : nothing}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-customer-picker': TkCustomerPicker;
  }
}
