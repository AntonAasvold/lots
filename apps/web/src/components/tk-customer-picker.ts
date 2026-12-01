import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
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
    label {
      display: grid;
      gap: 0.3rem;
      font-size: 0.85rem;
    }
    input {
      border: 1px solid var(--tk-line);
      border-radius: var(--tk-radius);
      padding: 0.45rem 0.6rem;
      font: inherit;
      background: var(--tk-paper);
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
    li button {
      width: 100%;
      text-align: left;
      border: 0;
      border-bottom: 1px solid var(--tk-line);
      background: transparent;
      padding: 0.55rem 0.7rem;
      cursor: pointer;
      font: inherit;
    }
    li:last-child button {
      border-bottom: 0;
    }
    li button:hover {
      background: var(--tk-accent-soft);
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
    }
    .actions button,
    .create button {
      border: 1px solid var(--tk-line);
      background: var(--tk-panel);
      border-radius: var(--tk-radius);
      padding: 0.4rem 0.7rem;
      cursor: pointer;
      font: inherit;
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
    this.q = (event.target as HTMLInputElement).value;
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
      <label>
        ${sv.customer.searchLabel}
        <input
          type="search"
          .value=${this.q}
          placeholder=${sv.customer.searchPlaceholder}
          @input=${this.onQuery}
        />
      </label>

      ${this.selected
        ? html`
            <div class="selected">
              ${this.selected.mode === 'existing'
                ? html`${this.selected.customer.name}
                    ${this.selected.customer.email
                      ? html` · ${this.selected.customer.email}`
                      : null}`
                : html`${sv.customer.newCustomer}: ${this.selected.customer.name}`}
              <div class="actions" style="margin-top: 0.5rem">
                <button type="button" @click=${this.clear}>${sv.customer.change}</button>
              </div>
            </div>
          `
        : null}

      ${!this.selected && this.results.length > 0
        ? html`
            <ul>
              ${this.results.map(
                (c) => html`
                  <li>
                    <button type="button" @click=${() => this.pickExisting(c)}>
                      <strong>${c.name}</strong>
                      ${c.email ? html`<div class="muted">${c.email}</div>` : null}
                    </button>
                  </li>
                `,
              )}
            </ul>
          `
        : null}

      ${!this.selected
        ? html`
            <div class="actions">
              <button type="button" @click=${() => (this.showCreate = !this.showCreate)}>
                ${sv.customer.createToggle}
              </button>
              ${this.searching ? html`<span class="muted">${sv.customer.searching}</span>` : null}
            </div>
          `
        : null}

      ${this.showCreate && !this.selected
        ? html`
            <div class="create">
              <label>
                ${sv.customer.name}
                <input .value=${this.createName} @input=${(e: Event) => (this.createName = (e.target as HTMLInputElement).value)} />
              </label>
              <label>
                ${sv.customer.email}
                <input type="email" .value=${this.createEmail} @input=${(e: Event) => (this.createEmail = (e.target as HTMLInputElement).value)} />
              </label>
              <label>
                ${sv.customer.phone}
                <input .value=${this.createPhone} @input=${(e: Event) => (this.createPhone = (e.target as HTMLInputElement).value)} />
              </label>
              <button type="button" @click=${this.confirmCreate}>${sv.customer.useNew}</button>
            </div>
          `
        : null}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-customer-picker': TkCustomerPicker;
  }
}
