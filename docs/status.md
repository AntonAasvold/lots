# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 10)

**Gjort**
- F1-04: `0007_customer_views` med `customer_tickets`/`customer_messages`, `author_display_name` på messages. MSG-02-test grönt.

**Nästa steg**
1. F1-05: domänkod för statusövergångar.

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra.
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Listformat: Lots `{ data, next_cursor }` gäller.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
