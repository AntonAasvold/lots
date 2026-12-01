import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { Marked } from 'marked';
import '@awesome.me/webawesome/dist/components/callout/callout.js';
import '@awesome.me/webawesome/dist/components/card/card.js';
import handbok from '../../../../docs/anvandare/handbok.md?raw';
import { sv } from '../i18n/sv.ts';

const markdown = new Marked({
  renderer: {
    heading({ tokens, depth }) {
      const text = this.parser.parseInline(tokens);
      const id = text
        .toLowerCase()
        .replace(/<[^>]+>/g, '')
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-|-$/g, '');
      return `<h${depth} id="${id}">${text}</h${depth}>\n`;
    },
  },
});

@customElement('tk-help-view')
export class TkHelpView extends LitElement {
  @state() private html = '';

  static styles = css`
    :host {
      display: block;
      max-width: 48rem;
    }
    h1.page {
      margin: 0 0 var(--tk-space-4);
      font-size: 1.4rem;
    }
    .links {
      display: flex;
      flex-wrap: wrap;
      gap: var(--tk-space-2);
      margin-bottom: var(--tk-space-4);
    }
    .links a {
      color: var(--tk-accent);
    }
    article {
      line-height: 1.5;
    }
    article :is(h1, h2, h3) {
      margin-top: var(--tk-space-5);
    }
    article table {
      border-collapse: collapse;
      width: 100%;
    }
    article th,
    article td {
      border: 1px solid var(--tk-line);
      padding: 0.4rem 0.55rem;
      text-align: left;
    }
    article code {
      font-family: var(--tk-font-mono);
      font-size: 0.9em;
    }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    void this.renderMarkdown();
  }

  private async renderMarkdown(): Promise<void> {
    this.html = await markdown.parse(handbok);
  }

  override render() {
    const apiDocs = '/docs';
    return html`
      <h1 class="page">${sv.help.title}</h1>
      <wa-callout variant="brand">
        ${sv.help.apiHint}
        <div class="links">
          <a href=${apiDocs} target="_blank" rel="noreferrer">${sv.help.openApiDocs}</a>
          <a href="/api/v1/openapi.json" target="_blank" rel="noreferrer">Integrations OpenAPI</a>
          <a href="/customer/v1/openapi.json" target="_blank" rel="noreferrer">Customer OpenAPI</a>
          <a href="/agent/v1/openapi.json" target="_blank" rel="noreferrer">Agent OpenAPI</a>
          <a href="/portal" target="_blank" rel="noreferrer">Testportal</a>
        </div>
      </wa-callout>
      <wa-card>
        <article>${unsafeHTML(this.html)}</article>
      </wa-card>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'tk-help-view': TkHelpView;
  }
}
