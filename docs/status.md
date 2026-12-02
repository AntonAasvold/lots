# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 8)

**Gjort**
- F1-02: `0004_tickets` (enums, sekvens från 10001, tickets/messages/attachments/ticket_events/notifications/outbox, köindex, search/NOTIFY-triggers) och `0005_tickets_append_only_grants` (revoke UPDATE/DELETE på messages och ticket_events).

**Nästa steg**
1. F1-03: integrations-tabeller.

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra.
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Listformat: Lots `{ data, next_cursor }` gäller.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
