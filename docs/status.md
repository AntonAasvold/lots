# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 25)

**Gjort**
- F3-05: `/tickets/new` med kundsök/ny kund och `/customers/:id` med kundens synliga ärenden.

**Nästa steg**
1. Merga öppna PR:er.
2. F3-06: Playwright E2E (skapa → svara → lös → stäng + live).

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra (implementerat i F3-01).
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
