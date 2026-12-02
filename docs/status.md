# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 27)

**Gjort**
- F3-06: Playwright E2E (skapa → svara → lös → stäng) med två agenter och live via SSE.
- `npm run test:e2e`, global seed-setup, CI-jobb `e2e`.
- Inloggningsfix (Keycloak `basic`/`sub` + seed-subjects) ligger i F3-05-branchen.

**Nästa steg**
1. Merga öppna PR:er (F0–F3).
2. Fas 4: Integrations-API (F4-01 kontrakt).

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra (implementerat i F3-01).
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
