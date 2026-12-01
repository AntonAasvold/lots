import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import '@awesome.me/webawesome/dist/components/badge/badge.js';
import { priorityBadgeVariant } from '../badge-variants.ts';
import { sv } from '../i18n/sv.ts';

@customElement('tk-priority-badge')
export class TkPriorityBadge extends LitElement {
  @property({ type: String }) priority = '';

  static styles = css`
    :host {
      display: inline-flex;
    }
  `;

  override render() {
    const label = sv.priority[this.priority as keyof typeof sv.priority] ?? this.priority;
    const appearance =
      this.priority === 'high' || this.priority === 'urgent' ? 'accent' : 'outlined';
    return html`
      <wa-badge variant=${priorityBadgeVariant(this.priority)} appearance=${appearance} pill>
        ${label}
      </wa-badge>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-priority-badge': TkPriorityBadge;
  }
}
