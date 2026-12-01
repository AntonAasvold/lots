# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 23)

**Gjort**
- F3-03: kölista med `tk-ticket-list`/`tk-ticket-row`, `tk-filter-bar`, `tk-search`, SSE-omladdning, tangentbord `j`/`k`/`Enter`/`/`.

**Nästa steg**
1. Merga öppna PR:er.
2. F3-04: ärendevy (tråd, composer, sidopanel, tidslinje).

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra (implementerat i F3-01).
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
