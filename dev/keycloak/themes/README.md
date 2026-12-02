# Keycloak-teman

`lots` är inloggningstemat för realm `lots` (Keycloak 26, parent `keycloak.v2`).
Formuläret använder Web Awesome (`wa-input`, `wa-button`, `wa-checkbox`, `wa-callout`).

Vendora om Web Awesome efter uppgradering:

```bash
npm run keycloak:sync-wa
```

Monteras till `/opt/keycloak/themes` i `compose.dev.yaml` och `deploy/demo/compose.yaml`.
Realm-importen sätter `loginTheme: lots`. Befintlig lokal Keycloak-databas importeras inte om; sätt temat i admin-konsolen eller via admin-API.
