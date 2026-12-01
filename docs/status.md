# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 19)

**Gjort**
- F2-05: `GET /customers` (sök/cursor), `GET /customers/{id}` med synliga ärenden, `GET/PATCH /notifications` (WRK-06). Tilldelning skapar notis till mottagaren.

**Nästa steg**
1. F2-06: SSE `GET /stream` via LISTEN/NOTIFY.

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra.
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
