# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 29)

**Gjort**
- Web Awesome formulär (core): sök, filter, kundväljare, nytt ärende, composer, ärende-sidebar med `wa-input`/`wa-textarea`/`wa-select`/`wa-button`.

**Nästa steg**
1. Merga öppna PR:er (F0–F3 + WA-grund + WA-formulär).
2. WA i listor/badges (status/prio, kölista) om önskat.
3. Fas 4: Integrations-API (F4-01).

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra (implementerat i F3-01).
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
