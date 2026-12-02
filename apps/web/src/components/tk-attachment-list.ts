import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { components } from '../data/schema.d.ts';
import { sv } from '../i18n/sv.ts';

type Attachment = components['schemas']['Attachment'];

@customElement('tk-attachment-list')
export class TkAttachmentList extends LitElement {
  @property({ attribute: false }) attachments: Attachment[] = [];

  static styles = css`
    :host {
      display: block;
    }
    h3 {
      margin: 0 0 var(--tk-space-2);
      font-size: 0.85rem;
      color: var(--tk-ink-muted);
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: var(--tk-space-1);
    }
    li {
      font-size: 0.9rem;
      padding: 0.35rem 0;
      border-bottom: 1px solid var(--tk-line);
    }
    .empty {
      color: var(--tk-ink-muted);
      margin: 0;
      font-size: 0.9rem;
    }
  `;

  override render() {
    return html`
      <h3>${sv.ticket.attachments}</h3>
      ${this.attachments.length === 0
        ? html`<p class="empty">${sv.ticket.noAttachments}</p>`
        : html`
            <ul>
              ${this.attachments.map(
                (a) => html`
                  <li>${a.filename} · ${(a.size_bytes / 1024).toFixed(0)} kB · ${a.status}</li>
                `,
              )}
            </ul>
          `}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-attachment-list': TkAttachmentList;
  }
}
