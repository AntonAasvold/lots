import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { Session } from './auth.ts';
import { apiClient, subscribeAgentStream, TicketStore, unwrap, type Api, type SseHandle } from './data/index.ts';
import { isTypingTarget } from './keyboard.ts';
import { defaultQueuePath, matchRoute, navigate, ROUTES } from './router.ts';
import { sv } from './i18n/sv.ts';
import './components/tk-sidebar.ts';
import './components/tk-topbar.ts';
import './components/tk-notifications.ts';
import './views/login-view.ts';
import './views/queue-view.ts';
import './views/new-ticket-view.ts';
import './views/customer-view.ts';
import './views/help-view.ts';
import './views/admin-api-clients-view.ts';
import './views/admin-webhooks-view.ts';
import './components/tk-ticket-view.ts';
import type { TkTopbar } from './components/tk-topbar.ts';
import type { components } from './data/schema.d.ts';

type Me = {
  id: string;
  display_name: string;
  email: string;
  role: string;
  groups: components['schemas']['Group'][];
};

@customElement('tk-app')
export class TkApp extends LitElement {
  @property({ attribute: false }) session!: Session;
  @property({ attribute: 'api-base' }) apiBase = '';

  @state() private path = location.pathname;
  @state() private me: Me | null = null;
  @state() private bootstrapping = true;
  @state() private signingIn = false;
  @state() private error = '';
  @state() private unreadCount = 0;
  @state() private searchQuery = '';
  @state() private navOpen = false;

  private api: Api | null = null;
  private store = new TicketStore();
  private sse: SseHandle | null = null;
  private unsubscribeStore: (() => void) | null = null;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  static styles = css`
    :host {
      display: block;
      min-height: 100vh;
      color: var(--tk-ink);
      background: var(--tk-paper);
      font-family: var(--tk-font-sans);
    }
    .shell {
      display: grid;
      grid-template-columns: var(--tk-sidebar-width) 1fr;
      grid-template-rows: var(--tk-topbar-height) 1fr;
      min-height: 100vh;
    }
    tk-sidebar {
      grid-row: 1 / span 2;
    }
    .nav-backdrop {
      display: none;
    }
    main {
      padding: var(--tk-space-5);
      min-width: 0;
    }
    .panel {
      background: var(--tk-panel);
      border: 1px solid var(--tk-line);
      border-radius: var(--tk-radius);
      padding: var(--tk-space-5);
      max-width: 48rem;
    }
    .error {
      color: var(--tk-danger);
      margin-top: var(--tk-space-3);
    }
    .center {
      display: grid;
      place-items: center;
      min-height: 100vh;
      color: var(--tk-ink-muted);
    }
    .tk-skip-link {
      position: absolute;
      left: var(--tk-space-3);
      top: -3rem;
      z-index: 1000;
      padding: var(--tk-space-2) var(--tk-space-3);
      background: var(--tk-panel);
      color: var(--tk-ink);
      border: 1px solid var(--tk-line);
      border-radius: var(--tk-radius);
    }
    .tk-skip-link:focus {
      top: var(--tk-space-3);
    }
    @media (max-width: 800px) {
      .shell {
        grid-template-columns: 1fr;
        grid-template-rows: var(--tk-topbar-height) 1fr;
      }
      tk-sidebar {
        position: fixed;
        top: 0;
        left: 0;
        bottom: 0;
        z-index: 40;
        width: min(20rem, 86vw);
        height: 100%;
        grid-row: auto;
        border-right: 1px solid var(--tk-line);
        transform: translateX(-105%);
        transition: transform 0.2s ease;
        box-shadow: 4px 0 24px color-mix(in srgb, var(--tk-ink) 12%, transparent);
      }
      .shell.nav-open tk-sidebar {
        transform: translateX(0);
      }
      .nav-backdrop {
        display: none;
        position: fixed;
        inset: 0;
        z-index: 30;
        border: 0;
        padding: 0;
        margin: 0;
        background: color-mix(in srgb, var(--tk-ink) 40%, transparent);
        cursor: pointer;
      }
      .shell.nav-open .nav-backdrop {
        display: block;
      }
      main {
        padding: var(--tk-space-3);
      }
    }
    @media (min-width: 801px) {
      .nav-backdrop {
        display: none !important;
      }
    }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('tk-navigate', this.onNavigate);
    window.addEventListener('popstate', this.onNavigate);
    window.addEventListener('keydown', this.onGlobalKeyDown);
    this.unsubscribeStore = this.store.subscribe((event) => {
      if (event.type === 'notification.created') {
        this.unreadCount += 1;
      }
    });
    void this.bootstrap();
  }

  override disconnectedCallback(): void {
    window.removeEventListener('tk-navigate', this.onNavigate);
    window.removeEventListener('popstate', this.onNavigate);
    window.removeEventListener('keydown', this.onGlobalKeyDown);
    this.sse?.close();
    this.unsubscribeStore?.();
    if (this.searchTimer) clearTimeout(this.searchTimer);
    document.body.style.overflow = '';
    super.disconnectedCallback();
  }

  override updated(changed: Map<string, unknown>): void {
    if (changed.has('navOpen')) {
      document.body.style.overflow = this.navOpen ? 'hidden' : '';
    }
  }

  private onNavigate = (): void => {
    this.path = location.pathname;
    this.navOpen = false;
    this.requestUpdate();
  };

  private onGlobalKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.navOpen) {
      event.preventDefault();
      this.navOpen = false;
      return;
    }
    if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
    if (isTypingTarget(event.target, event)) return;
    event.preventDefault();
    const topbar = this.renderRoot.querySelector('tk-topbar') as TkTopbar | null;
    topbar?.focusSearch();
  };

  private onSearch = (event: Event): void => {
    const q = (event as CustomEvent<{ q: string }>).detail.q;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.searchQuery = q;
    }, 200);
  };

  private async bootstrap(): Promise<void> {
    this.bootstrapping = true;
    this.error = '';
    try {
      if (!this.session) {
        throw new Error('OIDC-session saknas');
      }
      if (location.pathname === '/callback') {
        const next = await this.session.completeSignIn();
        history.replaceState(null, '', next);
        this.path = next;
      }

      const token = await this.session.token();
      if (!token) {
        this.me = null;
        this.sse?.close();
        this.sse = null;
        if (location.pathname !== '/login') {
          navigate('/login');
          this.path = '/login';
        }
        return;
      }

      this.api = apiClient(`${this.apiBase}/agent/v1`, this.session);
      const me = await unwrap(this.api.GET('/me'));
      this.me = me as Me;
      this.startSse();
      if (location.pathname === '/login' || location.pathname === '/') {
        navigate(defaultQueuePath());
        this.path = defaultQueuePath();
      }
    } catch (err) {
      const problem = err as { title?: string; detail?: string; message?: string };
      this.error = problem.detail ?? problem.title ?? problem.message ?? String(err);
      this.me = null;
    } finally {
      this.bootstrapping = false;
    }
  }

  private startSse(): void {
    this.sse?.close();
    this.sse = subscribeAgentStream({
      baseUrl: this.apiBase,
      session: this.session,
      store: this.store,
    });
  }

  get dataLayer(): { api: Api | null; store: TicketStore } {
    return { api: this.api, store: this.store };
  }

  private async onSignIn(): Promise<void> {
    this.signingIn = true;
    try {
      await this.session.signIn(defaultQueuePath());
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err);
      this.signingIn = false;
    }
  }

  private async onSignOut(): Promise<void> {
    await this.session.signOut();
  }

  private renderPlaceholder(text: string) {
    return html`<div class="panel"><p>${text}</p></div>`;
  }

  private renderMain() {
    const matched = matchRoute(ROUTES, this.path);
    const name = matched?.route.name ?? 'home';
    switch (name) {
      case 'queue':
      case 'home':
        return html`
          <tk-queue-view
            .api=${this.api}
            .store=${this.store}
            .queue=${matched?.params.queue ?? 'mine_open'}
            .q=${this.searchQuery}
          ></tk-queue-view>
        `;
      case 'ticket':
        return html`
          <tk-ticket-view
            .api=${this.api}
            .store=${this.store}
            .number=${Number(matched?.params.number ?? 0)}
            .agentId=${this.me?.id ?? ''}
            .groups=${this.me?.groups ?? []}
          ></tk-ticket-view>
        `;
      case 'ticket-new':
        return html`
          <tk-new-ticket-view .api=${this.api} .groups=${this.me?.groups ?? []}></tk-new-ticket-view>
        `;
      case 'customer':
        return html`
          <tk-customer-view
            .api=${this.api}
            .customerId=${matched?.params.id ?? ''}
          ></tk-customer-view>
        `;
      case 'help':
        return html`<tk-help-view></tk-help-view>`;
      case 'admin':
        if (this.me?.role !== 'admin') {
          return this.renderPlaceholder(sv.shell.unauthorized);
        }
        return html`
          <tk-admin-api-clients-view
            .api=${this.api}
            .groups=${this.me.groups ?? []}
          ></tk-admin-api-clients-view>
        `;
      case 'admin-webhooks':
        if (this.me?.role !== 'admin') {
          return this.renderPlaceholder(sv.shell.unauthorized);
        }
        return html`<tk-admin-webhooks-view .api=${this.api}></tk-admin-webhooks-view>`;
      default:
        return html`
          <tk-queue-view
            .api=${this.api}
            .store=${this.store}
            queue="mine_open"
            .q=${this.searchQuery}
          ></tk-queue-view>
        `;
    }
  }

  override render() {
    if (this.bootstrapping) {
      return html`<div class="center">${sv.shell.loading}</div>`;
    }

    if (!this.me) {
      return html`
        <tk-login-view
          .busy=${this.signingIn}
          .error=${this.error}
          @tk-sign-in=${() => void this.onSignIn()}
        ></tk-login-view>
      `;
    }

    return html`
      <a class="tk-skip-link" href="#tk-main">${sv.shell.skipToContent}</a>
      <div
        class="shell ${this.navOpen ? 'nav-open' : ''}"
        @tk-search=${this.onSearch}
        @tk-toggle-nav=${() => {
          this.navOpen = !this.navOpen;
        }}
      >
        <button
          type="button"
          class="nav-backdrop"
          tabindex="-1"
          aria-label=${sv.topbar.closeMenu}
          @click=${() => {
            this.navOpen = false;
          }}
        ></button>
        <tk-sidebar
          id="tk-nav"
          .path=${this.path}
          .isAdmin=${this.me.role === 'admin'}
        ></tk-sidebar>
        <tk-topbar
          .displayName=${this.me.display_name}
          .unreadCount=${this.unreadCount}
          .query=${this.searchQuery}
          .navOpen=${this.navOpen}
          @tk-sign-out=${() => void this.onSignOut()}
        ></tk-topbar>
        <main id="tk-main">${this.renderMain()}</main>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-app': TkApp;
  }
}
