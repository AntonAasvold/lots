import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { sv } from '../i18n/sv.ts';

@customElement('tk-search')
export class TkSearch extends LitElement {
  @property({ type: String }) value = '';
  @property({ type: String }) placeholder = sv.topbar.searchPlaceholder;
  @property({ type: Boolean }) disabled = false;

  static styles = css`
    :host {
      display: block;
      min-width: 0;
    }
    input {
      width: 100%;
      max-width: 28rem;
      border: 1px solid var(--tk-line);
      border-radius: var(--tk-radius);
      padding: 0.45rem 0.7rem;
      background: var(--tk-paper);
      color: var(--tk-ink);
      font: inherit;
    }
    input:focus {
      outline: 2px solid var(--tk-focus);
      outline-offset: 1px;
    }
  `;

  private onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.value = value;
    this.dispatchEvent(
      new CustomEvent('tk-search', {
        detail: { q: value },
        bubbles: true,
        composed: true,
      }),
    );
  }

  focusInput(): void {
    this.renderRoot.querySelector('input')?.focus();
  }

  override render() {
    return html`
      <input
        type="search"
        .value=${this.value}
        placeholder=${this.placeholder}
        aria-label=${this.placeholder}
        ?disabled=${this.disabled}
        @input=${this.onInput}
      />
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-search': TkSearch;
  }
}
