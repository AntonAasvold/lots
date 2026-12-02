import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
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
    label {
      display: grid;
      gap: 0.25rem;
      font-size: 0.75rem;
      color: var(--tk-ink-muted);
    }
    select {
      min-width: 10rem;
      border: 1px solid var(--tk-line);
      border-radius: var(--tk-radius);
      padding: 0.4rem 0.5rem;
      background: var(--tk-panel);
      font: inherit;
    }
    button {
      border: 1px solid var(--tk-line);
      background: var(--tk-panel);
      border-radius: var(--tk-radius);
      padding: 0.4rem 0.7rem;
      cursor: pointer;
      font: inherit;
    }
    button:hover {
      background: var(--tk-accent-soft);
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
        <label>
          ${sv.list.status}
          <select @change=${this.onStatus}>
            <option value="">${sv.list.any}</option>
            ${STATUSES.map(
              (s) => html`
                <option value=${s} ?selected=${this.status[0] === s}>${sv.status[s]}</option>
              `,
            )}
          </select>
        </label>
        <label>
          ${sv.list.priority}
          <select @change=${this.onPriority}>
            <option value="">${sv.list.any}</option>
            ${PRIORITIES.map(
              (p) => html`
                <option value=${p} ?selected=${this.priority[0] === p}>${sv.priority[p]}</option>
              `,
            )}
          </select>
        </label>
        <button type="button" @click=${this.clear}>${sv.list.clearFilters}</button>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-filter-bar': TkFilterBar;
  }
}
