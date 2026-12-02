import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { sv } from '../i18n/sv.ts';

@customElement('tk-priority-badge')
export class TkPriorityBadge extends LitElement {
  @property({ type: String }) priority = '';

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
    :host([priority='high']) span,
    :host([priority='urgent']) span {
      border-color: var(--tk-danger);
      color: var(--tk-danger);
    }
  `;

  override render() {
    const label = sv.priority[this.priority as keyof typeof sv.priority] ?? this.priority;
    return html`<span>${label}</span>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-priority-badge': TkPriorityBadge;
  }
}
