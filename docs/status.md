# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 11)

**Gjort**
- F1-05: ren statusmaskin i `@lots/tickets` (`transitionTicket`, `applyCustomerReply`, `applyPublicAgentReply`). Tester för TCK-02/09, MSG-06/07.

**Nästa steg**
1. F1-06: repository-skrivväg med events + outbox i samma transaktion.

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra.
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Listformat: Lots `{ data, next_cursor }` gäller.
- Statusövergångsmatrisen i `modules/tickets/src/status.ts` är föreslagen (SPEC säger bara att den definieras centralt) – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
