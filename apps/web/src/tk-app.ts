import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { Session } from './auth.ts';
import { apiClient, subscribeAgentStream, TicketStore, unwrap, type Api, type SseHandle } from './data/index.ts';
import { defaultQueuePath, matchRoute, navigate, ROUTES } from './router.ts';
import { sv } from './i18n/sv.ts';
import './components/tk-sidebar.ts';
import './components/tk-topbar.ts';
import './components/tk-notifications.ts';
import './views/login-view.ts';

type Me = {
  id: string;
  display_name: string;
  email: string;
  role: string;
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

  private api: Api | null = null;
  private store = new TicketStore();
  private sse: SseHandle | null = null;
  private unsubscribeStore: (() => void) | null = null;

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
    @media (max-width: 800px) {
      .shell {
        grid-template-columns: 1fr;
        grid-template-rows: auto var(--tk-topbar-height) 1fr;
      }
      tk-sidebar {
        grid-row: auto;
        border-right: 0;
        border-bottom: 1px solid var(--tk-line);
      }
    }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('tk-navigate', this.onNavigate);
    window.addEventListener('popstate', this.onNavigate);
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
    this.sse?.close();
    this.unsubscribeStore?.();
    super.disconnectedCallback();
  }

  private onNavigate = (): void => {
    this.path = location.pathname;
    this.requestUpdate();
  };

  private async bootstrap(): Promise<void> {
    this.bootstrapping = true;
    this.error = '';
    try {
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

  /** Exposed for later views (F3-03+). */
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
        return this.renderPlaceholder(
          `${sv.shell.placeholderQueue} (${matched?.params.queue ?? ''})`,
        );
      case 'ticket':
        return this.renderPlaceholder(
          `${sv.shell.placeholderTicket} #${matched?.params.number ?? ''}`,
        );
      case 'ticket-new':
        return this.renderPlaceholder(sv.shell.placeholderNew);
      case 'customer':
        return this.renderPlaceholder(
          `${sv.shell.placeholderCustomer} (${matched?.params.id ?? ''})`,
        );
      case 'admin':
        return this.renderPlaceholder(sv.shell.placeholderAdmin);
      default:
        return this.renderPlaceholder(sv.shell.placeholderQueue);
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
          @tk-sign-in=${() => void this.onSignIn()}
        ></tk-login-view>
        ${this.error ? html`<p class="error center">${this.error}</p>` : nothing}
      `;
    }

    return html`
      <div class="shell">
        <tk-sidebar .path=${this.path}></tk-sidebar>
        <tk-topbar
          .displayName=${this.me.display_name}
          .unreadCount=${this.unreadCount}
          @tk-sign-out=${() => void this.onSignOut()}
        ></tk-topbar>
        <main>${this.renderMain()}</main>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-app': TkApp;
  }
}
