import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { sv } from '../i18n/sv.ts';

@customElement('tk-topbar')
export class TkTopbar extends LitElement {
  @property({ type: String }) displayName = '';
  @property({ type: Number }) unreadCount = 0;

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
    input {
      width: 100%;
      max-width: 28rem;
      border: 1px solid var(--tk-line);
      border-radius: var(--tk-radius);
      padding: 0.45rem 0.7rem;
      background: var(--tk-paper);
      color: var(--tk-ink);
    }
    input:focus {
      outline: 2px solid var(--tk-focus);
      outline-offset: 1px;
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
    button {
      border: 1px solid var(--tk-line);
      background: var(--tk-panel);
      border-radius: var(--tk-radius);
      padding: 0.4rem 0.7rem;
      cursor: pointer;
    }
    button:hover {
      background: var(--tk-accent-soft);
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

  private onSignOut(): void {
    this.dispatchEvent(new CustomEvent('tk-sign-out', { bubbles: true, composed: true }));
  }

  override render() {
    return html`
      <div class="bar">
        <div class="search">
          <input
            type="search"
            placeholder=${sv.topbar.searchPlaceholder}
            aria-label=${sv.topbar.searchPlaceholder}
            disabled
          />
        </div>
        <div class="actions">
          <tk-notifications .count=${this.unreadCount}></tk-notifications>
          <span class="who">${sv.topbar.signedInAs} ${this.displayName}</span>
          <button type="button" @click=${this.onSignOut}>${sv.topbar.signOut}</button>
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
