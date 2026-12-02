import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import '@awesome.me/webawesome/dist/components/icon/icon.js';
import '@awesome.me/webawesome/dist/components/input/input.js';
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
    wa-input {
      width: 100%;
      max-width: 28rem;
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
    this.renderRoot.querySelector('wa-input')?.focus();
  }

  override render() {
    return html`
      <wa-input
        type="search"
        .value=${this.value}
        placeholder=${this.placeholder}
        aria-label=${this.placeholder}
        ?disabled=${this.disabled}
        clearable
        @input=${this.onInput}
      >
        <wa-icon slot="start" name="magnifying-glass" aria-hidden="true"></wa-icon>
      </wa-input>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-search': TkSearch;
  }
}
