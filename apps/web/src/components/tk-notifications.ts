import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import '@awesome.me/webawesome/dist/components/badge/badge.js';
import '@awesome.me/webawesome/dist/components/button/button.js';
import '@awesome.me/webawesome/dist/components/icon/icon.js';
import { sv } from '../i18n/sv.ts';

@customElement('tk-notifications')
export class TkNotifications extends LitElement {
  @property({ type: Number }) count = 0;

  static styles = css`
    :host {
      display: inline-flex;
      align-items: center;
    }
  `;

  override render() {
    return html`
      <wa-button
        variant="neutral"
        appearance="outlined"
        size="small"
        aria-label=${sv.topbar.notifications}
        disabled
      >
        <wa-icon slot="start" name="bell" aria-hidden="true"></wa-icon>
        ${sv.topbar.notifications}
        ${this.count > 0
          ? html`<wa-badge variant="brand" pill>${this.count}</wa-badge>`
          : nothing}
      </wa-button>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-notifications': TkNotifications;
  }
}
