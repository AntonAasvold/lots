# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 32)

**Gjort**
- F4-02: API-nyckelauth (hash, scopes, last_used_at, rate limit 60/min) + `GET /api/v1/whoami`.
- API-dokumentation à la Petvold: Scalar på `/docs`, OpenAPI på `/agent/v1/openapi.json|yaml` och `/api/v1/openapi.json|yaml`.
- Användarhandbok `docs/anvandare/handbok.md` nåbar i webben under **Dokumentation** (`/help`).

**Beslut (öppna frågor)**
- Externa id:n i integrations-API: `tkt_`-id (inte nakna uuid).
- Inloggning: OIDC (Keycloak/Entra), inte lokal e-post/lösenord i Lots-UI.

**Nästa steg**
1. Merga öppna PR:er.
2. F4-03 Idempotens för integrations-API.
3. F4-04 Endpoints (tickets/messages/…).

**Öppet**
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
