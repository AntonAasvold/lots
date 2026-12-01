# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 28)

**Gjort**
- Web Awesome-grund (Petvold-mönster, endast core): `@awesome.me/webawesome`, `wa-theme-lots`, lokala FA-ikoner, login/topbar/notiser med `wa-*`.

**Nästa steg**
1. Merga öppna PR:er (F0–F3 + WA-grund).
2. Fortsätt WA i formulär (nytt ärende, filter, composer, sidebar).
3. Fas 4: Integrations-API (F4-01).

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra (implementerat i F3-01).
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
