import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { sv } from '../i18n/sv.ts';

@customElement('tk-login-view')
export class TkLoginView extends LitElement {
  @property({ type: Boolean }) busy = false;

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
    .card {
      width: min(24rem, 100%);
      background: var(--tk-panel);
      border: 1px solid var(--tk-line);
      border-radius: calc(var(--tk-radius) + 2px);
      padding: var(--tk-space-6);
    }
    h1 {
      margin: 0 0 var(--tk-space-2);
      font-size: 1.75rem;
    }
    p {
      margin: 0 0 var(--tk-space-5);
      color: var(--tk-ink-muted);
      line-height: 1.45;
    }
    button {
      width: 100%;
      border: 0;
      border-radius: var(--tk-radius);
      padding: 0.75rem 1rem;
      background: var(--tk-accent);
      color: white;
      font-weight: 600;
      cursor: pointer;
    }
    button:hover:not(:disabled) {
      background: var(--tk-accent-hover);
    }
    button:disabled {
      opacity: 0.7;
      cursor: wait;
    }
  `;

  private onLogin(): void {
    this.dispatchEvent(new CustomEvent('tk-sign-in', { bubbles: true, composed: true }));
  }

  override render() {
    return html`
      <div class="card">
        <h1>${sv.login.title}</h1>
        <p>${sv.login.body}</p>
        <button type="button" ?disabled=${this.busy} @click=${this.onLogin}>
          ${this.busy ? sv.login.loading : sv.login.button}
        </button>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-login-view': TkLoginView;
  }
}
