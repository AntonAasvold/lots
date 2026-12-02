import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { sv } from '../i18n/sv.ts';

@customElement('tk-notifications')
export class TkNotifications extends LitElement {
  @property({ type: Number }) count = 0;

  static styles = css`
    :host {
      display: inline-flex;
    }
    button {
      border: 1px solid var(--tk-line);
      background: var(--tk-panel);
      border-radius: var(--tk-radius);
      padding: 0.4rem 0.7rem;
      cursor: pointer;
    }
    .badge {
      display: inline-block;
      min-width: 1.25rem;
      margin-left: 0.25rem;
      padding: 0 0.3rem;
      border-radius: 999px;
      background: var(--tk-accent);
      color: white;
      font-size: 0.75rem;
      text-align: center;
    }
  `;

  override render() {
    return html`
      <button type="button" aria-label=${sv.topbar.notifications} disabled>
        ${sv.topbar.notifications}
        ${this.count > 0 ? html`<span class="badge">${this.count}</span>` : null}
      </button>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-notifications': TkNotifications;
  }
}
