# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 9)

**Gjort**
- F1-03: `0006_integrations` med api_clients, webhook_endpoints/deliveries, inbox, idempotency_keys, outbox.

**Nästa steg**
1. F1-04: kundvyer `customer_tickets` / `customer_messages`.

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra.
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Listformat: Lots `{ data, next_cursor }` gäller.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
