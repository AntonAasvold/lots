# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 12)

**Gjort**
- F1-06: `insertTicketWithEventAndOutbox` + `withTransaction`; test att outbox-fel rullar tillbaka (NFR-10).
- `0008_tickets_external_ref_unique`: unikhet bara när `external_ref` är satt (flera UI-ärenden med null tillåts).

**Nästa steg**
1. F1-07: policyfunktioner.

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra.
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Statusövergångsmatrisen i `modules/tickets/src/status.ts` är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
