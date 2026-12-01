import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { components } from '../data/schema.d.ts';
import { sv } from '../i18n/sv.ts';
import './tk-message.ts';

type Message = components['schemas']['Message'];

@customElement('tk-message-thread')
export class TkMessageThread extends LitElement {
  @property({ attribute: false }) messages: Message[] = [];

  static styles = css`
    :host {
      display: grid;
      gap: var(--tk-space-3);
    }
    .empty {
      color: var(--tk-ink-muted);
      margin: 0;
    }
  `;

  override render() {
    if (this.messages.length === 0) {
      return html`<p class="empty">${sv.ticket.noMessages}</p>`;
    }
    return html`${this.messages.map((m) => html`<tk-message .message=${m}></tk-message>`)}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-message-thread': TkMessageThread;
  }
}
