import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import '@awesome.me/webawesome/dist/components/button/button.js';
import '@awesome.me/webawesome/dist/components/icon/icon.js';
import { sv } from '../i18n/sv.ts';
import './tk-search.ts';
import './tk-notifications.ts';
import type { TkSearch } from './tk-search.ts';

@customElement('tk-topbar')
export class TkTopbar extends LitElement {
  @property({ type: String }) displayName = '';
  @property({ type: Number }) unreadCount = 0;
  @property({ type: String }) query = '';

  static styles = css`
    :host {
      display: block;
      height: var(--tk-topbar-height);
      border-bottom: 1px solid var(--tk-line);
      background: var(--tk-panel);
    }
    .bar {
      height: 100%;
      display: flex;
      align-items: center;
      gap: var(--tk-space-3);
      padding: 0 var(--tk-space-4);
    }
    .search {
      flex: 1;
      min-width: 0;
    }
    .actions {
      display: flex;
      align-items: center;
      gap: var(--tk-space-2);
      margin-left: auto;
    }
    .who {
      color: var(--tk-ink-muted);
      font-size: 0.875rem;
      white-space: nowrap;
    }
  `;

  private onSignOut(): void {
    this.dispatchEvent(new CustomEvent('tk-sign-out', { bubbles: true, composed: true }));
  }

  focusSearch(): void {
    const search = this.renderRoot.querySelector('tk-search') as TkSearch | null;
    search?.focusInput();
  }

  override render() {
    return html`
      <div class="bar">
        <div class="search">
          <tk-search .value=${this.query}></tk-search>
        </div>
        <div class="actions">
          <tk-notifications .count=${this.unreadCount}></tk-notifications>
          <span class="who">${sv.topbar.signedInAs} ${this.displayName}</span>
          <wa-button variant="neutral" appearance="outlined" size="small" @click=${this.onSignOut}>
            <wa-icon slot="start" name="arrow-right-from-bracket" aria-hidden="true"></wa-icon>
            ${sv.topbar.signOut}
          </wa-button>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-topbar': TkTopbar;
  }
}
