# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 7)

**Gjort**
- F1-01: `@lots/common` med `createId`/`isId`, migreringar `0002_identity` och `0003_customers` (unik `nulls not distinct` på `api_client_id, external_ref`), DB-tester gröna.

**Nästa steg**
1. F1-02: tickets-tabeller, enums, index, triggers.

**Öppet**
- Specen säger att inloggningsvyn har e-post/lösenord och glömt lösenord, men inloggningen är OIDC. Förslag: `/login` skickar vidare till Keycloak/Entra.
- Specen säger att externa anrop använder ärendets `id` (uuid), men id:n är text med prefix (`tkt_…`). Förslag: `tkt_`-id eller `number`.
- Petvold använder `{ items, nextCursor }` för listor, Lots-specen `{ data, next_cursor }`. Lots-specen gäller (ADR 0002).
- Öppna frågor i `docs/SPEC.md` blockerar inte Fas 0–2.
- Officiella `minio/minio`-images går inte att dra anonymt; compose använder `cleanstart/minio`.
