# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 31)

**Gjort**
- F4-01: OpenAPI-kontrakt `contracts/api.yaml` för integrations-API (`/api/v1`).

**Nästa steg**
1. Merga öppna PR:er.
2. F4-02: API-nycklar (format, hash, scopes, rate limit).

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra (implementerat i F3-01).
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number` (kontraktet använder `tkt_`-id).
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
