# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 4)

**Gjort**
- F0-04: `apps/api` (Hono, `/healthz`, `/readyz`, `X-Request-Id`, JSON-loggar), `apps/worker` (start/shutdown), `apps/web` (Vite + Lit `tk-app`). `npm run dev` startar alla tre. Tester för readyz 200/503. API på port 18080 (undviker Petvold).

**Nästa steg**
1. Uppdrag F0-05: Dockerfiles och GitHub Actions CI.

**Öppet**
- Specen säger att inloggningsvyn har e-post/lösenord och glömt lösenord, men inloggningen är OIDC. Förslag: `/login` skickar vidare till Keycloak/Entra, lösenord hanteras där.
- Specen säger att externa anrop använder ärendets `id` (uuid), men id:n är text med prefix (`tkt_…`). Förslag: `tkt_`-id eller `number`.
- Petvold använder `{ items, nextCursor }` för listor, Lots-specen `{ data, next_cursor }`. Lots-specen gäller tills annat beslutas.
- Öppna frågor i `docs/SPEC.md` (roller från token eller system, kundidentitet över portaler m.fl.) blockerar inte Fas 0–2.
- Officiella `minio/minio`-images går inte att dra anonymt just nu; compose använder `cleanstart/minio` (samma MinIO-binär). Byt tillbaka när Docker Hub tillåter det.
