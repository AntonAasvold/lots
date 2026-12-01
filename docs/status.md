# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 17)

**Gjort**
- F2-03: `GET /agent/v1/tickets` (köer/filter/sök/cursor), `GET /tickets/{number}`, `GET /tickets/{number}/events` med policyfiltrering.

**Nästa steg**
1. F2-04: skriva ärenden och meddelanden.

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra.
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
