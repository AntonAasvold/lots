import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import '@awesome.me/webawesome/dist/components/badge/badge.js';
import '@awesome.me/webawesome/dist/components/card/card.js';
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
    :host([data-internal]) wa-card {
      border-style: dashed;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: var(--tk-space-2);
      margin-bottom: var(--tk-space-2);
      color: var(--tk-ink-muted);
      font-size: 0.8rem;
      align-items: center;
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
      <wa-card>
        <div class="meta">
          <span>${author}</span>
          ${m.internal
            ? html`<wa-badge variant="brand" appearance="outlined" pill
                >${sv.ticket.internal}</wa-badge
              >`
            : html`<wa-badge variant="neutral" appearance="outlined" pill
                >${sv.ticket.public}</wa-badge
              >`}
          <span>${when}</span>
        </div>
        <p class="body">${m.body}</p>
      </wa-card>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-message': TkMessage;
  }
}
