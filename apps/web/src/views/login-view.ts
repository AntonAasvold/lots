import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import '@awesome.me/webawesome/dist/components/button/button.js';
import '@awesome.me/webawesome/dist/components/callout/callout.js';
import '@awesome.me/webawesome/dist/components/card/card.js';
import '@awesome.me/webawesome/dist/components/icon/icon.js';
import { sv } from '../i18n/sv.ts';

@customElement('tk-login-view')
export class TkLoginView extends LitElement {
  @property({ type: Boolean }) busy = false;
  @property({ type: String }) error = '';

  static styles = css`
    :host {
      display: grid;
      place-items: center;
      min-height: 100vh;
      padding: var(--tk-space-6);
      background:
        radial-gradient(circle at top left, var(--tk-accent-soft), transparent 40%),
        var(--tk-paper);
    }
    .stack {
      display: grid;
      gap: var(--tk-space-5);
      justify-items: center;
      width: min(24rem, 100%);
    }
    .logo {
      display: block;
      width: min(16rem, 72vw);
      height: auto;
    }
    wa-card {
      width: 100%;
    }
    .body {
      display: grid;
      gap: var(--tk-space-4);
    }
    p {
      margin: 0;
      color: var(--tk-ink-muted);
      line-height: 1.45;
    }
    wa-button {
      width: 100%;
    }
  `;

  private onLogin(): void {
    this.dispatchEvent(new CustomEvent('tk-sign-in', { bubbles: true, composed: true }));
  }

  override render() {
    return html`
      <div class="stack">
        <img class="logo" src="/lots-logo.svg" alt=${sv.appName} width="291" height="90" />
        <wa-card>
          <h1 slot="header">${sv.login.title}</h1>
          <div class="body">
            <p>${sv.login.body}</p>
            ${this.error
              ? html`<wa-callout variant="danger">${this.error}</wa-callout>`
              : nothing}
            <wa-button
              variant="brand"
              ?loading=${this.busy}
              ?disabled=${this.busy}
              @click=${this.onLogin}
            >
              <wa-icon slot="start" name="right-to-bracket" aria-hidden="true"></wa-icon>
              ${this.busy ? sv.login.loading : sv.login.button}
            </wa-button>
          </div>
        </wa-card>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-login-view': TkLoginView;
  }
}
