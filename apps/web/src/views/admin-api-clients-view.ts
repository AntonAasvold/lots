import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import '@awesome.me/webawesome/dist/components/button/button.js';
import '@awesome.me/webawesome/dist/components/callout/callout.js';
import '@awesome.me/webawesome/dist/components/checkbox/checkbox.js';
import '@awesome.me/webawesome/dist/components/input/input.js';
import '@awesome.me/webawesome/dist/components/option/option.js';
import '@awesome.me/webawesome/dist/components/select/select.js';
import type { Api } from '../data/client.ts';
import { unwrap } from '../data/client.ts';
import { sv } from '../i18n/sv.ts';

type ClientRow = {
  id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  default_group_id?: string | null;
  active: boolean;
  last_used_at?: string | null;
};

const SCOPE_OPTIONS = [
  'tickets:read',
  'tickets:write',
  'tickets:internal',
  'customer',
] as const;

@customElement('tk-admin-api-clients-view')
export class TkAdminApiClientsView extends LitElement {
  @property({ attribute: false }) api!: Api;
  @property({ attribute: false }) groups: Array<{ id: string; name: string }> = [];

  @state() private clients: ClientRow[] = [];
  @state() private loading = true;
  @state() private error = '';
  @state() private name = '';
  @state() private scopes: string[] = ['tickets:read', 'tickets:write'];
  @state() private groupId = '';
  @state() private creating = false;
  @state() private oneTimeKey = '';

  static styles = css`
    :host {
      display: block;
      max-width: 48rem;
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
    .scopes {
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
      font-size: 0.92rem;
    }
    code.key {
      font-family: var(--tk-font-mono);
      word-break: break-all;
    }
    .muted {
      color: var(--tk-ink-muted);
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
      const page = await unwrap(
        this.api.GET('/admin/api-clients', {}),
      );
      this.clients = (page.data ?? []) as ClientRow[];
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err);
    } finally {
      this.loading = false;
    }
  }

  private toggleScope(scope: string, checked: boolean): void {
    if (checked) {
      if (!this.scopes.includes(scope)) this.scopes = [...this.scopes, scope];
    } else {
      this.scopes = this.scopes.filter((s) => s !== scope);
    }
  }

  private async onCreate(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.name.trim() || this.scopes.length === 0) {
      this.error = sv.admin.apiClients.validation;
      return;
    }
    this.creating = true;
    this.error = '';
    this.oneTimeKey = '';
    try {
      const created = await unwrap(
        this.api.POST('/admin/api-clients', {
          params: { header: { 'Idempotency-Key': crypto.randomUUID() } },
          body: {
            name: this.name.trim(),
            scopes: this.scopes,
            ...(this.groupId ? { default_group_id: this.groupId } : {}),
          },
        }),
      );
      this.oneTimeKey = created.api_key;
      this.name = '';
      await this.load();
    } catch (err) {
      const problem = err as { title?: string; detail?: string };
      this.error = problem.detail ?? problem.title ?? String(err);
    } finally {
      this.creating = false;
    }
  }

  override render() {
    return html`
      <h1>${sv.admin.apiClients.title}</h1>
      <p class="muted">${sv.admin.apiClients.intro}</p>

      ${this.error ? html`<wa-callout variant="danger">${this.error}</wa-callout>` : nothing}
      ${this.oneTimeKey
        ? html`
            <wa-callout variant="warning">
              ${sv.admin.apiClients.keyOnce}
              <p><code class="key">${this.oneTimeKey}</code></p>
            </wa-callout>
          `
        : nothing}

      <h2>${sv.admin.apiClients.create}</h2>
      <form @submit=${(e: Event) => void this.onCreate(e)}>
        <wa-input
          label=${sv.admin.apiClients.name}
          .value=${this.name}
          @input=${(e: Event) => {
            this.name = (e.target as HTMLInputElement).value;
          }}
          required
        ></wa-input>
        <div>
          <div class="muted">${sv.admin.apiClients.scopes}</div>
          <div class="scopes">
            ${SCOPE_OPTIONS.map(
              (scope) => html`
                <wa-checkbox
                  ?checked=${this.scopes.includes(scope)}
                  @change=${(e: Event) => {
                    const el = e.target as HTMLInputElement;
                    this.toggleScope(scope, el.checked);
                  }}
                  >${scope}</wa-checkbox
                >
              `,
            )}
          </div>
        </div>
        <wa-select
          label=${sv.admin.apiClients.defaultGroup}
          .value=${this.groupId}
          @change=${(e: Event) => {
            this.groupId = (e.target as HTMLSelectElement).value;
          }}
        >
          <wa-option value="">${sv.admin.apiClients.noGroup}</wa-option>
          ${this.groups.map(
            (g) => html`<wa-option value=${g.id}>${g.name}</wa-option>`,
          )}
        </wa-select>
        <wa-button type="submit" variant="brand" ?disabled=${this.creating}>
          ${this.creating ? sv.admin.apiClients.creating : sv.admin.apiClients.create}
        </wa-button>
      </form>

      <h2>${sv.admin.apiClients.list}</h2>
      ${this.loading
        ? html`<p class="muted">${sv.shell.loading}</p>`
        : this.clients.length === 0
          ? html`<p class="muted">${sv.admin.apiClients.empty}</p>`
          : html`
              <table>
                <thead>
                  <tr>
                    <th>${sv.admin.apiClients.name}</th>
                    <th>${sv.admin.apiClients.prefix}</th>
                    <th>${sv.admin.apiClients.scopes}</th>
                    <th>${sv.admin.apiClients.active}</th>
                  </tr>
                </thead>
                <tbody>
                  ${this.clients.map(
                    (c) => html`
                      <tr>
                        <td>${c.name}</td>
                        <td><code>${c.key_prefix}</code></td>
                        <td>${c.scopes.join(', ')}</td>
                        <td>${c.active ? sv.admin.apiClients.yes : sv.admin.apiClients.no}</td>
                      </tr>
                    `,
                  )}
                </tbody>
              </table>
            `}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-admin-api-clients-view': TkAdminApiClientsView;
  }
}
