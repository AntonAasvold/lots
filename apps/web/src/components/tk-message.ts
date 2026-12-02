import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { components } from '../data/schema.d.ts';
import { sv } from '../i18n/sv.ts';

type Message = components['schemas']['Message'];

@customElement('tk-message')
export class TkMessage extends LitElement {
  @property({ attribute: false }) message!: Message;

  static styles = css`
    :host {
      display: block;
    }
    article {
      border: 1px solid var(--tk-line);
      border-radius: var(--tk-radius);
      padding: var(--tk-space-3) var(--tk-space-4);
      background: var(--tk-panel);
    }
    :host([data-internal]) article {
      background: color-mix(in srgb, var(--tk-accent-soft) 45%, white);
      border-style: dashed;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: var(--tk-space-2);
      margin-bottom: var(--tk-space-2);
      color: var(--tk-ink-muted);
      font-size: 0.8rem;
    }
    .tag {
      font-weight: 600;
      color: var(--tk-accent);
    }
    .body {
      white-space: pre-wrap;
      line-height: 1.45;
      margin: 0;
    }
  `;

  override updated(): void {
    if (this.message?.internal) this.setAttribute('data-internal', '');
    else this.removeAttribute('data-internal');
  }

  override render() {
    const m = this.message;
    const when = new Date(m.created_at).toLocaleString('sv-SE');
    const author = m.author_display_name || m.author_type;
    return html`
      <article>
        <div class="meta">
          <span>${author}</span>
          ${m.internal ? html`<span class="tag">${sv.ticket.internal}</span>` : html`<span>${sv.ticket.public}</span>`}
          <span>${when}</span>
        </div>
        <p class="body">${m.body}</p>
      </article>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-message': TkMessage;
  }
}
