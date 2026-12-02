import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import '@awesome.me/webawesome/dist/components/button/button.js';
import '@awesome.me/webawesome/dist/components/button-group/button-group.js';
import '@awesome.me/webawesome/dist/components/textarea/textarea.js';
import { sv } from '../i18n/sv.ts';

@customElement('tk-composer')
export class TkComposer extends LitElement {
  @property({ type: Boolean }) internal = false;
  @property({ type: Boolean }) busy = false;
  @state() private body = '';

  static styles = css`
    :host {
      display: block;
      border: 1px solid var(--tk-line);
      border-radius: var(--tk-radius);
      background: var(--tk-panel);
      padding: var(--tk-space-3);
    }
    .mode {
      margin-bottom: var(--tk-space-2);
    }
    wa-textarea {
      width: 100%;
    }
    .actions {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: var(--tk-space-2);
      gap: var(--tk-space-2);
    }
    .hint {
      color: var(--tk-ink-muted);
      font-size: 0.8rem;
    }
    @media (max-width: 800px) {
      :host {
        position: sticky;
        bottom: 0;
        z-index: 5;
        border-radius: var(--tk-radius) var(--tk-radius) 0 0;
        box-shadow: 0 -4px 16px color-mix(in srgb, var(--tk-ink) 8%, transparent);
      }
      .hint {
        display: none;
      }
      .actions {
        justify-content: flex-end;
      }
      wa-button {
        min-width: 6.5rem;
      }
    }
  `;

  focusEditor(): void {
    this.renderRoot.querySelector('wa-textarea')?.focus();
  }

  setInternal(internal: boolean): void {
    this.internal = internal;
    this.focusEditor();
  }

  private setMode(internal: boolean): void {
    this.internal = internal;
  }

  private onInput(event: Event): void {
    this.body = (event.target as HTMLTextAreaElement).value ?? '';
  }

  private onKeyDown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      this.submit();
    }
  }

  private submit(): void {
    const text = this.body.trim();
    if (!text || this.busy) return;
    this.dispatchEvent(
      new CustomEvent('tk-send', {
        detail: { body: text, internal: this.internal },
        bubbles: true,
        composed: true,
      }),
    );
  }

  clear(): void {
    this.body = '';
  }

  override render() {
    return html`
      <div class="mode" role="group" aria-label=${sv.ticket.replyMode}>
        <wa-button-group>
          <wa-button
            size="small"
            variant=${!this.internal ? 'brand' : 'neutral'}
            appearance=${!this.internal ? 'accent' : 'outlined'}
            @click=${() => this.setMode(false)}
          >
            ${sv.ticket.public}
          </wa-button>
          <wa-button
            size="small"
            variant=${this.internal ? 'brand' : 'neutral'}
            appearance=${this.internal ? 'accent' : 'outlined'}
            @click=${() => this.setMode(true)}
          >
            ${sv.ticket.internal}
          </wa-button>
        </wa-button-group>
      </div>
      <wa-textarea
        rows="4"
        resize="vertical"
        .value=${this.body}
        placeholder=${this.internal ? sv.ticket.internalPlaceholder : sv.ticket.publicPlaceholder}
        @input=${this.onInput}
        @keydown=${this.onKeyDown}
      ></wa-textarea>
      <div class="actions">
        <span class="hint">${sv.ticket.sendHint}</span>
        <wa-button
          variant="brand"
          ?loading=${this.busy}
          ?disabled=${this.busy || !this.body.trim()}
          @click=${this.submit}
        >
          ${sv.ticket.send}
        </wa-button>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-composer': TkComposer;
  }
}
