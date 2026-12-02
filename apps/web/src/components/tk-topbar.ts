import { LitElement, css, html, nothing } from 'lit';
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
  @property({ type: Boolean }) navOpen = false;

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
    .menu {
      display: none;
      flex-shrink: 0;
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
      flex-shrink: 0;
    }
    .who {
      color: var(--tk-ink-muted);
      font-size: 0.875rem;
      white-space: nowrap;
    }
    .sign-out-label {
      display: inline;
    }
    @media (max-width: 800px) {
      .bar {
        gap: var(--tk-space-2);
        padding: 0 var(--tk-space-3);
      }
      .menu {
        display: inline-flex;
      }
      .who {
        display: none;
      }
      .sign-out-label {
        display: none;
      }
    }
  `;

  private onSignOut(): void {
    this.dispatchEvent(new CustomEvent('tk-sign-out', { bubbles: true, composed: true }));
  }

  private onToggleNav(): void {
    this.dispatchEvent(new CustomEvent('tk-toggle-nav', { bubbles: true, composed: true }));
  }

  focusSearch(): void {
    const search = this.renderRoot.querySelector('tk-search') as TkSearch | null;
    search?.focusInput();
  }

  override render() {
    return html`
      <div class="bar">
        <wa-button
          class="menu"
          variant="neutral"
          appearance="plain"
          size="small"
          aria-label=${this.navOpen ? sv.topbar.closeMenu : sv.topbar.openMenu}
          aria-expanded=${this.navOpen ? 'true' : 'false'}
          aria-controls="tk-nav"
          @click=${this.onToggleNav}
        >
          ${this.navOpen
            ? html`<wa-icon name="xmark" aria-hidden="true"></wa-icon>`
            : html`<wa-icon name="bars" aria-hidden="true"></wa-icon>`}
        </wa-button>
        <div class="search">
          <tk-search .value=${this.query}></tk-search>
        </div>
        <div class="actions">
          <tk-notifications .count=${this.unreadCount}></tk-notifications>
          ${this.displayName
            ? html`<span class="who">${sv.topbar.signedInAs} ${this.displayName}</span>`
            : nothing}
          <wa-button variant="neutral" appearance="outlined" size="small" @click=${this.onSignOut}>
            <wa-icon slot="start" name="arrow-right-from-bracket" aria-hidden="true"></wa-icon>
            <span class="sign-out-label">${sv.topbar.signOut}</span>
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
