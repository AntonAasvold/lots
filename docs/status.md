# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 22)

**Gjort**
- F3-02: typad `openapi-fetch`-klient från `agent.yaml`, `TicketStore`-cache och SSE-prenumeration som uppdaterar cachen; `tk-app` använder klienten för `/me` och startar SSE efter inloggning.

**Nästa steg**
1. Merga öppna PR:er.
2. F3-03: kölista (`tk-ticket-list`, filter, sök, `j`/`k`).

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra (implementerat i F3-01).
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
