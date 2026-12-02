import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import '@awesome.me/webawesome/dist/components/button/button.js';
import '@awesome.me/webawesome/dist/components/option/option.js';
import '@awesome.me/webawesome/dist/components/select/select.js';
import { sv } from '../i18n/sv.ts';

export type FilterState = {
  status: string[];
  priority: string[];
};

const STATUSES = [
  'new',
  'open',
  'pending_customer',
  'pending_internal',
  'resolved',
  'closed',
] as const;

const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;

@customElement('tk-filter-bar')
export class TkFilterBar extends LitElement {
  @property({ attribute: false }) status: string[] = [];
  @property({ attribute: false }) priority: string[] = [];

  static styles = css`
    :host {
      display: block;
    }
    .bar {
      display: flex;
      flex-wrap: wrap;
      gap: var(--tk-space-3);
      align-items: end;
    }
    wa-select {
      min-width: 10rem;
    }
    @media (max-width: 800px) {
      .bar {
        display: grid;
        grid-template-columns: 1fr;
        align-items: stretch;
      }
      wa-select {
        min-width: 0;
        width: 100%;
      }
      wa-button {
        width: 100%;
      }
    }
  `;

  private emit(): void {
    this.dispatchEvent(
      new CustomEvent('tk-filter', {
        detail: { status: [...this.status], priority: [...this.priority] } satisfies FilterState,
        bubbles: true,
        composed: true,
      }),
    );
  }

  private onStatus(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.status = value ? [value] : [];
    this.emit();
  }

  private onPriority(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.priority = value ? [value] : [];
    this.emit();
  }

  private clear(): void {
    this.status = [];
    this.priority = [];
    this.emit();
  }

  override render() {
    return html`
      <div class="bar">
        <wa-select
          label=${sv.list.status}
          value=${this.status[0] ?? ''}
          @change=${this.onStatus}
        >
          <wa-option value="">${sv.list.any}</wa-option>
          ${STATUSES.map((s) => html`<wa-option value=${s}>${sv.status[s]}</wa-option>`)}
        </wa-select>
        <wa-select
          label=${sv.list.priority}
          value=${this.priority[0] ?? ''}
          @change=${this.onPriority}
        >
          <wa-option value="">${sv.list.any}</wa-option>
          ${PRIORITIES.map((p) => html`<wa-option value=${p}>${sv.priority[p]}</wa-option>`)}
        </wa-select>
        <wa-button variant="neutral" appearance="outlined" @click=${this.clear}>
          ${sv.list.clearFilters}
        </wa-button>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-filter-bar': TkFilterBar;
  }
}
