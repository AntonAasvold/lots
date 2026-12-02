import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import '@awesome.me/webawesome/dist/components/badge/badge.js';
import { statusBadgeVariant } from '../badge-variants.ts';
import { sv } from '../i18n/sv.ts';

@customElement('tk-status-badge')
export class TkStatusBadge extends LitElement {
  @property({ type: String }) status = '';

  static styles = css`
    :host {
      display: inline-flex;
    }
  `;

  override render() {
    const label = sv.status[this.status as keyof typeof sv.status] ?? this.status;
    return html`
      <wa-badge variant=${statusBadgeVariant(this.status)} appearance="outlined" pill>
        ${label}
      </wa-badge>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-status-badge': TkStatusBadge;
  }
}
