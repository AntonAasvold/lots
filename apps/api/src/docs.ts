/**
 * Clickable API page for development (Petvold pattern): Scalar loads the OpenAPI
 * contracts from the API. Prefer local/dev use; CDN script is pinned.
 */

export const SCALAR_VERSION = '1.76.4';

export type DocsSource = { url: string; title: string };

export type DocsOptions = {
  sources: DocsSource[];
  defaultApiKey?: string;
};

export function docsPage({ sources, defaultApiKey }: DocsOptions): string {
  const config = {
    sources,
    hideClientButton: false,
    defaultHttpClient: { targetKey: 'shell', clientKey: 'curl' },
    authentication: defaultApiKey
      ? {
          preferredSecurityScheme: 'apiKeyAuth',
          securitySchemes: {
            apiKeyAuth: { token: defaultApiKey },
            bearerAuth: { token: '' },
          },
        }
      : undefined,
  };
  return `<!doctype html>
<html lang="sv">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Lots API</title>
</head>
<body>
  <div id="app"></div>
  <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@${SCALAR_VERSION}"></script>
  <script>Scalar.createApiReference('#app', ${JSON.stringify(config)});</script>
</body>
</html>`;
}
