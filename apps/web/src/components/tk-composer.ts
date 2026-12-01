import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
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
      display: flex;
      gap: var(--tk-space-2);
      margin-bottom: var(--tk-space-2);
    }
    .mode button {
      border: 1px solid var(--tk-line);
      background: var(--tk-paper);
      border-radius: var(--tk-radius);
      padding: 0.35rem 0.65rem;
      cursor: pointer;
      font: inherit;
    }
    .mode button.active {
      background: var(--tk-accent);
      border-color: var(--tk-accent);
      color: white;
    }
    textarea {
      width: 100%;
      min-height: 6rem;
      resize: vertical;
      border: 1px solid var(--tk-line);
      border-radius: var(--tk-radius);
      padding: 0.6rem 0.7rem;
      font: inherit;
      background: var(--tk-paper);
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
    .send {
      border: 0;
      border-radius: var(--tk-radius);
      background: var(--tk-accent);
      color: white;
      padding: 0.5rem 0.9rem;
      cursor: pointer;
      font: inherit;
      font-weight: 600;
    }
    .send:disabled {
      opacity: 0.6;
      cursor: wait;
    }
  `;

  focusEditor(): void {
    this.renderRoot.querySelector('textarea')?.focus();
  }

  setInternal(internal: boolean): void {
    this.internal = internal;
    this.focusEditor();
  }

  private setMode(internal: boolean): void {
    this.internal = internal;
  }

  private onInput(event: Event): void {
    this.body = (event.target as HTMLTextAreaElement).value;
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
        <button
          type="button"
          class=${!this.internal ? 'active' : ''}
          @click=${() => this.setMode(false)}
        >
          ${sv.ticket.public}
        </button>
        <button
          type="button"
          class=${this.internal ? 'active' : ''}
          @click=${() => this.setMode(true)}
        >
          ${sv.ticket.internal}
        </button>
      </div>
      <textarea
        .value=${this.body}
        placeholder=${this.internal ? sv.ticket.internalPlaceholder : sv.ticket.publicPlaceholder}
        @input=${this.onInput}
        @keydown=${this.onKeyDown}
      ></textarea>
      <div class="actions">
        <span class="hint">${sv.ticket.sendHint}</span>
        <button class="send" type="button" ?disabled=${this.busy || !this.body.trim()} @click=${this.submit}>
          ${sv.ticket.send}
        </button>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-composer': TkComposer;
  }
}
