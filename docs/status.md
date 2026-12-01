# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 20)

**Gjort**
- F2-06: `GET /agent/v1/stream` (SSE) via Postgres `LISTEN/NOTIFY` på `ticket_changed` och `agent_notification`, filtrerat med `canReadTicket` / agent-id. Fas 2 klar i kod (PR:er att merga).

**Nästa steg**
1. Merga öppna PR:er F2-01…F2-06 (och tidigare om de fortfarande är öppna).
2. F3-01: handläggarapp-skal med OIDC PKCE.

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra.
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
