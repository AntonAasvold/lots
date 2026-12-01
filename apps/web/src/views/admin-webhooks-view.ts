import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import '@awesome.me/webawesome/dist/components/button/button.js';
import '@awesome.me/webawesome/dist/components/checkbox/checkbox.js';
import '@awesome.me/webawesome/dist/components/input/input.js';
import '@awesome.me/webawesome/dist/components/option/option.js';
import '@awesome.me/webawesome/dist/components/select/select.js';
import type { Api } from '../data/client.ts';
import { unwrap } from '../data/client.ts';
import { sv } from '../i18n/sv.ts';

type ClientRow = { id: string; name: string };
type WebhookRow = {
  id: string;
  api_client_id: string;
  url: string;
  event_types: string[];
  active: boolean;
};
type DeliveryRow = {
  id: string;
  event_id: string;
  status: string;
  attempts: number;
  last_response_code?: number | null;
  last_error?: string | null;
  created_at: string;
};

const EVENT_OPTIONS = [
  'ticket.created.v1',
  'ticket.updated.v1',
  'ticket.status_changed.v1',
  'ticket.assigned.v1',
  'message.created.v1',
  'ticket.closed.v1',
] as const;

@customElement('tk-admin-webhooks-view')
export class TkAdminWebhooksView extends LitElement {
  @property({ attribute: false }) api!: Api;

  @state() private clients: ClientRow[] = [];
  @state() private hooks: WebhookRow[] = [];
  @state() private deliveries: DeliveryRow[] = [];
  @state() private selectedId = '';
  @state() private loading = true;
  @state() private error = '';
  @state() private clientId = '';
  @state() private url = '';
  @state() private secret = '';
  @state() private events: string[] = ['ticket.created.v1'];
  @state() private creating = false;

  static styles = css`
    :host {
      display: block;
      max-width: 56rem;
    }
    h1 {
      margin: 0 0 var(--tk-space-4);
      font-size: 1.4rem;
    }
    h2 {
      margin: var(--tk-space-5) 0 var(--tk-space-3);
      font-size: 1.05rem;
    }
    form {
      display: grid;
      gap: var(--tk-space-3);
      margin-bottom: var(--tk-space-4);
    }
    .events {
      display: flex;
      flex-wrap: wrap;
      gap: var(--tk-space-3);
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      border-bottom: 1px solid var(--tk-line);
      text-align: left;
      padding: 0.45rem 0.35rem;
      font-size: 0.9rem;
      vertical-align: top;
    }
    tr.selected {
      background: color-mix(in srgb, var(--tk-accent, #0f766e) 8%, transparent);
    }
    button.linkish {
      background: none;
      border: 0;
      color: var(--tk-accent, #0f766e);
      cursor: pointer;
      padding: 0;
      font: inherit;
      text-align: left;
    }
    .muted {
      color: var(--tk-ink-muted);
    }
    .error {
      color: var(--tk-danger);
    }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    void this.load();
  }

  private async load(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const [clientsPage, hooksPage] = await Promise.all([
        unwrap(this.api.GET('/admin/api-clients', {})),
        unwrap(this.api.GET('/admin/webhooks', {})),
      ]);
      this.clients = (clientsPage.data ?? []).map((c) => ({
        id: c.id,
        name: c.name,
      }));
      this.hooks = (hooksPage.data ?? []) as WebhookRow[];
      if (!this.clientId && this.clients[0]) this.clientId = this.clients[0].id;
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err);
    } finally {
      this.loading = false;
    }
  }

  private toggleEvent(type: string, checked: boolean): void {
    if (checked) {
      if (!this.events.includes(type)) this.events = [...this.events, type];
    } else {
      this.events = this.events.filter((t) => t !== type);
    }
  }

  private async onCreate(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.clientId || !this.url.trim() || this.secret.trim().length < 16 || this.events.length === 0) {
      this.error = sv.admin.webhooks.validation;
      return;
    }
    this.creating = true;
    this.error = '';
    try {
      await unwrap(
        this.api.POST('/admin/webhooks', {
          params: { header: { 'Idempotency-Key': crypto.randomUUID() } },
          body: {
            api_client_id: this.clientId,
            url: this.url.trim(),
            event_types: this.events,
            secret: this.secret.trim(),
            active: true,
          },
        }),
      );
      this.url = '';
      this.secret = '';
      await this.load();
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err);
    } finally {
      this.creating = false;
    }
  }

  private async toggleActive(hook: WebhookRow): Promise<void> {
    this.error = '';
    try {
      await unwrap(
        this.api.PATCH('/admin/webhooks/{id}', {
          params: { path: { id: hook.id } },
          body: { active: !hook.active },
        }),
      );
      await this.load();
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err);
    }
  }

  private async selectHook(id: string): Promise<void> {
    this.selectedId = id;
    this.deliveries = [];
    this.error = '';
    try {
      const page = await unwrap(
        this.api.GET('/admin/webhooks/{id}/deliveries', {
          params: { path: { id } },
        }),
      );
      this.deliveries = (page.data ?? []) as DeliveryRow[];
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err);
    }
  }

  private clientName(id: string): string {
    return this.clients.find((c) => c.id === id)?.name ?? id;
  }

  override render() {
    return html`
      <h1>${sv.admin.webhooks.title}</h1>
      <p class="muted">${sv.admin.webhooks.intro}</p>
      ${this.error ? html`<p class="error">${this.error}</p>` : nothing}

      <h2>${sv.admin.webhooks.create}</h2>
      <form @submit=${this.onCreate}>
        <wa-select
          label=${sv.admin.webhooks.client}
          .value=${this.clientId}
          @change=${(e: Event) => {
            this.clientId = (e.target as HTMLSelectElement).value;
          }}
        >
          ${this.clients.map((c) => html`<wa-option value=${c.id}>${c.name}</wa-option>`)}
        </wa-select>
        <wa-input
          label=${sv.admin.webhooks.url}
          .value=${this.url}
          @input=${(e: Event) => {
            this.url = (e.target as HTMLInputElement).value;
          }}
        ></wa-input>
        <wa-input
          label=${sv.admin.webhooks.secret}
          type="password"
          .value=${this.secret}
          @input=${(e: Event) => {
            this.secret = (e.target as HTMLInputElement).value;
          }}
        ></wa-input>
        <div>
          <div class="muted">${sv.admin.webhooks.events}</div>
          <div class="events">
            ${EVENT_OPTIONS.map(
              (t) => html`
                <wa-checkbox
                  ?checked=${this.events.includes(t)}
                  @change=${(e: Event) => {
                    this.toggleEvent(t, (e.target as HTMLInputElement).checked);
                  }}
                  >${t}</wa-checkbox
                >
              `,
            )}
          </div>
        </div>
        <wa-button type="submit" variant="brand" ?disabled=${this.creating}>
          ${this.creating ? sv.admin.webhooks.creating : sv.admin.webhooks.create}
        </wa-button>
      </form>

      <h2>${sv.admin.webhooks.list}</h2>
      ${this.loading
        ? html`<p class="muted">${sv.shell.loading}</p>`
        : this.hooks.length === 0
          ? html`<p class="muted">${sv.admin.webhooks.empty}</p>`
          : html`
              <table>
                <thead>
                  <tr>
                    <th>${sv.admin.webhooks.client}</th>
                    <th>${sv.admin.webhooks.url}</th>
                    <th>${sv.admin.webhooks.events}</th>
                    <th>${sv.admin.webhooks.active}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  ${this.hooks.map(
                    (h) => html`
                      <tr class=${h.id === this.selectedId ? 'selected' : ''}>
                        <td>
                          <button class="linkish" type="button" @click=${() => this.selectHook(h.id)}>
                            ${this.clientName(h.api_client_id)}
                          </button>
                        </td>
                        <td>${h.url}</td>
                        <td>${h.event_types.join(', ')}</td>
                        <td>${h.active ? sv.admin.webhooks.yes : sv.admin.webhooks.no}</td>
                        <td>
                          <wa-button size="small" variant="neutral" @click=${() => this.toggleActive(h)}>
                            ${h.active ? sv.admin.webhooks.deactivate : sv.admin.webhooks.activate}
                          </wa-button>
                        </td>
                      </tr>
                    `,
                  )}
                </tbody>
              </table>
            `}

      ${this.selectedId
        ? html`
            <h2>${sv.admin.webhooks.deliveries}</h2>
            ${this.deliveries.length === 0
              ? html`<p class="muted">${sv.admin.webhooks.deliveriesEmpty}</p>`
              : html`
                  <table>
                    <thead>
                      <tr>
                        <th>${sv.admin.webhooks.eventId}</th>
                        <th>${sv.admin.webhooks.status}</th>
                        <th>${sv.admin.webhooks.attempts}</th>
                        <th>${sv.admin.webhooks.response}</th>
                        <th>${sv.admin.webhooks.when}</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${this.deliveries.map(
                        (d) => html`
                          <tr>
                            <td><code>${d.event_id}</code></td>
                            <td>${d.status}</td>
                            <td>${d.attempts}</td>
                            <td>${d.last_response_code ?? '—'} ${d.last_error ?? ''}</td>
                            <td>${d.created_at}</td>
                          </tr>
                        `,
                      )}
                    </tbody>
                  </table>
                `}
          `
        : nothing}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-admin-webhooks-view': TkAdminWebhooksView;
  }
}
