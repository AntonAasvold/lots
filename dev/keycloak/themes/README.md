# Keycloak-teman

`lots` är inloggningstemat för realm `lots` (Keycloak 26, parent `keycloak.v2`).
Färger och typografi speglar `apps/web/src/styles/tokens.css`.

Monteras till `/opt/keycloak/themes` i `compose.dev.yaml` och `deploy/demo/compose.yaml`.
Realm-importen sätter `loginTheme: lots`. Befintlig lokal Keycloak-databas importeras inte om; sätt temat i admin-konsolen eller uppdatera realm via `kcadm`.
