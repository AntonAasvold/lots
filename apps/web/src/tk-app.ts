import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';

@customElement('tk-app')
export class TkApp extends LitElement {
  static styles = css`
    :host {
      display: block;
      font-family: system-ui, sans-serif;
      padding: 2rem;
    }
  `;

  override render() {
    return html`<p>Lots</p>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-app': TkApp;
  }
}
