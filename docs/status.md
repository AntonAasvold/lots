# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 16)

**Gjort**
- F2-02: OIDC via `jose` + JWKS, `findOrCreateAgent`, `GET /agent/v1/me`. Keycloak-realm med `openid`-scope så access token får `sub`. Integrationstester gröna mot lokal Keycloak.

**Nästa steg**
1. F2-03: lista och läsa ärenden.

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra.
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Statusövergångsmatrisen i `modules/tickets/src/status.ts` är föreslagen – granska gärna.
- Efter Keycloak-realmändring: `drop database keycloak` + restart om gammal import saknar `sub`.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
