import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import '@awesome.me/webawesome/dist/components/button/button.js';
import '@awesome.me/webawesome/dist/components/icon/icon.js';
import { sv } from '../i18n/sv.ts';
import { navigate } from '../router.ts';

type NavItem = { href: string; label: string; icon: string };

@customElement('tk-sidebar')
export class TkSidebar extends LitElement {
  @property({ type: String }) path = '/';
  @property({ type: Boolean }) isAdmin = false;

  static styles = css`
    :host {
      display: block;
      height: 100%;
      background: var(--tk-panel);
      border-right: 1px solid var(--tk-line);
      padding: var(--tk-space-5) var(--tk-space-4);
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
    }
    .brand {
      display: grid;
      gap: var(--tk-space-2);
      margin: 0 0 var(--tk-space-5);
    }
    .brand img {
      display: block;
      width: min(100%, 11.5rem);
      height: auto;
    }
    .brand span {
      display: block;
      font-size: 0.75rem;
      font-weight: 500;
      color: var(--tk-ink-muted);
    }
    nav {
      display: grid;
      gap: var(--tk-space-1);
    }
    .section {
      margin: var(--tk-space-4) 0 var(--tk-space-2);
      font-size: 0.7rem;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--tk-ink-muted);
    }
    wa-button {
      width: 100%;
      justify-content: flex-start;
    }
  `;

  private queues: NavItem[] = [
    { href: '/queues/mine_open', label: sv.nav.mineOpen, icon: 'inbox' },
    { href: '/queues/unassigned', label: sv.nav.unassigned, icon: 'user' },
    { href: '/queues/pending_customer', label: sv.nav.pendingCustomer, icon: 'clock' },
    { href: '/queues/all_groups', label: sv.nav.allGroups, icon: 'users' },
    { href: '/queues/recently_resolved', label: sv.nav.recentlyResolved, icon: 'circle-check' },
  ];

  private go(href: string): void {
    navigate(href);
  }

  private isActive(href: string): boolean {
    return this.path === href || this.path.startsWith(`${href}/`);
  }

  private navButton(item: NavItem) {
    const active = this.isActive(item.href);
    return html`
      <wa-button
        variant=${active ? 'brand' : 'neutral'}
        appearance=${active ? 'accent' : 'plain'}
        @click=${() => this.go(item.href)}
      >
        <wa-icon slot="start" name=${item.icon} aria-hidden="true"></wa-icon>
        ${item.label}
      </wa-button>
    `;
  }

  override render() {
    return html`
      <p class="brand">
        <img src="/lots-logo.svg" alt=${sv.appName} width="291" height="90" />
        <span>${sv.tagline}</span>
      </p>
      <nav aria-label=${sv.nav.queues}>
        <div class="section">${sv.nav.queues}</div>
        ${this.queues.map((item) => this.navButton(item))}
        <div class="section">${sv.nav.newTicket}</div>
        ${this.navButton({
          href: '/tickets/new',
          label: sv.nav.newTicket,
          icon: 'plus',
        })}
        <div class="section">${sv.nav.help}</div>
        ${this.navButton({
          href: '/help',
          label: sv.nav.help,
          icon: 'book',
        })}
        ${this.isAdmin
          ? html`
              <div class="section">${sv.nav.admin}</div>
              ${this.navButton({
                href: '/admin',
                label: sv.admin.apiClients.title,
                icon: 'key',
              })}
              ${this.navButton({
                href: '/admin/webhooks',
                label: sv.admin.webhooks.title,
                icon: 'plug',
              })}
            `
          : null}
      </nav>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-sidebar': TkSidebar;
  }
}
