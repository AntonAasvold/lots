import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { sv } from '../i18n/sv.ts';
import { navigate } from '../router.ts';

type NavItem = { href: string; label: string };

@customElement('tk-sidebar')
export class TkSidebar extends LitElement {
  @property({ type: String }) path = '/';

  static styles = css`
    :host {
      display: block;
      height: 100%;
      background: var(--tk-panel);
      border-right: 1px solid var(--tk-line);
      padding: var(--tk-space-5) var(--tk-space-4);
    }
    .brand {
      font-weight: 700;
      letter-spacing: 0.02em;
      margin: 0 0 var(--tk-space-5);
      font-size: 1.25rem;
    }
    .brand span {
      display: block;
      font-size: 0.75rem;
      font-weight: 500;
      color: var(--tk-ink-muted);
      margin-top: var(--tk-space-1);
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
    a,
    button.link {
      display: block;
      width: 100%;
      text-align: left;
      border: 0;
      background: transparent;
      color: var(--tk-ink);
      padding: 0.55rem 0.7rem;
      border-radius: var(--tk-radius);
      cursor: pointer;
    }
    a:hover,
    button.link:hover {
      background: var(--tk-accent-soft);
    }
    a.active,
    button.link.active {
      background: var(--tk-accent);
      color: white;
    }
  `;

  private queues: NavItem[] = [
    { href: '/queues/mine_open', label: sv.nav.mineOpen },
    { href: '/queues/unassigned', label: sv.nav.unassigned },
    { href: '/queues/pending_customer', label: sv.nav.pendingCustomer },
    { href: '/queues/all_groups', label: sv.nav.allGroups },
    { href: '/queues/recently_resolved', label: sv.nav.recentlyResolved },
  ];

  private go(event: Event, href: string): void {
    event.preventDefault();
    navigate(href);
  }

  private isActive(href: string): boolean {
    return this.path === href || this.path.startsWith(`${href}/`);
  }

  override render() {
    return html`
      <p class="brand">${sv.appName}<span>${sv.tagline}</span></p>
      <nav aria-label=${sv.nav.queues}>
        <div class="section">${sv.nav.queues}</div>
        ${this.queues.map(
          (item) => html`
            <a
              href=${item.href}
              class=${this.isActive(item.href) ? 'active' : ''}
              @click=${(e: Event) => this.go(e, item.href)}
              >${item.label}</a
            >
          `,
        )}
        <div class="section">${sv.nav.newTicket}</div>
        <a
          href="/tickets/new"
          class=${this.isActive('/tickets/new') ? 'active' : ''}
          @click=${(e: Event) => this.go(e, '/tickets/new')}
          >${sv.nav.newTicket}</a
        >
      </nav>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-sidebar': TkSidebar;
  }
}
