import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { sv } from '../i18n/sv.ts';

@customElement('tk-status-badge')
export class TkStatusBadge extends LitElement {
  @property({ type: String }) status = '';

  static styles = css`
    :host {
      display: inline-block;
    }
    span {
      display: inline-block;
      padding: 0.1rem 0.45rem;
      border-radius: var(--tk-radius);
      border: 1px solid var(--tk-line);
      background: var(--tk-paper);
      font-size: 0.75rem;
    }
    :host([status='resolved']) span,
    :host([status='closed']) span {
      opacity: 0.8;
    }
  `;

  override render() {
    const label = sv.status[this.status as keyof typeof sv.status] ?? this.status;
    return html`<span>${label}</span>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-status-badge': TkStatusBadge;
  }
}
