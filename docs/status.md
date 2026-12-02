# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 26)

**Gjort**
- Fixa SPA-inloggning: Keycloak 26 kräver client scope `basic` (ger `sub`); `lots-web` hade `openid` som inte finns.
- Seed hämtar Keycloak-subjects så agent1 ser sina seedade ärenden efter login.
- Tidigare i passet: Vite-trädskakning av `tk-app` (`new TkApp()` i `main.ts`).

**Nästa steg**
1. Committa/PR:a inloggningsfixen (realm + seed + main.ts om ej inne).
2. Merga öppna PR:er.
3. F3-06: Playwright E2E (skapa → svara → lös → stäng + live).

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra (implementerat i F3-01).
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
