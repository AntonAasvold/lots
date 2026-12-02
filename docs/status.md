# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 21)

**Gjort**
- F3-01: Lit-skal med routing, design tokens, `tk-app`/`tk-sidebar`/`tk-topbar`/`tk-notifications`, `sv.ts`, OIDC Authorization Code + PKCE (`oidc-client-ts`), Vite-proxy mot API.

**Nästa steg**
1. Merga öppna PR:er (F0–F3-01).
2. F3-02: typad API-klient + SSE-dataskikt.

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra (implementerat i F3-01).
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
