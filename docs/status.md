# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 0)

**Gjort**
- Repot upplagt: mappstruktur enligt specen, `docs/SPEC.md` exporterad från specdokumentet, `CLAUDE.md`, `AGENTS.md`, Cursor-regler i `.cursor/rules/`, uppdragslista i `docs/uppdrag.md`, ADR-mall.

**Nästa steg**
1. Uppdrag F0-01 i `docs/uppdrag.md`: npm workspaces, TypeScript och testverktyg.

**Öppet**
- Specen säger att inloggningsvyn har e-post/lösenord och glömt lösenord, men inloggningen är OIDC. Förslag: `/login` skickar vidare till Keycloak/Entra, lösenord hanteras där.
- Specen säger att externa anrop använder ärendets `id` (uuid), men id:n är text med prefix (`tkt_…`). Förslag: `tkt_`-id eller `number`.
- Petvold använder `{ items, nextCursor }` för listor, Lots-specen `{ data, next_cursor }`. Lots-specen gäller tills annat beslutas.
- Öppna frågor i `docs/SPEC.md` (roller från token eller system, kundidentitet över portaler m.fl.) blockerar inte Fas 0–2.
