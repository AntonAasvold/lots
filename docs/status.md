# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 6)

**Gjort**
- F0-06: ADR 0001–0004 skrivna (modulgränser, kontrakt först, autentisering, outbox/CloudEvents) med status **Föreslagen** tills Anton granskar och sätter Beslutad.
- Fas 0 i uppdragslistan avbockad i brancher/PR:er 1–6 (stackade på varandra).

**Nästa steg**
1. Granska och merga PR:erna F0-01 … F0-06 i ordning (eller squash-stack).
2. Sätt ADR 0001–0004 till Beslutad vid godkännande.
3. Uppdrag F1-01: identity- och customers-tabeller + id-generator.

**Öppet**
- Specen säger att inloggningsvyn har e-post/lösenord och glömt lösenord, men inloggningen är OIDC. Förslag: `/login` skickar vidare till Keycloak/Entra, lösenord hanteras där. (ADR 0003 stöder förslaget.)
- Specen säger att externa anrop använder ärendets `id` (uuid), men id:n är text med prefix (`tkt_…`). Förslag: `tkt_`-id eller `number`.
- Petvold använder `{ items, nextCursor }` för listor, Lots-specen `{ data, next_cursor }`. Lots-specen gäller (ADR 0002).
- Öppna frågor i `docs/SPEC.md` (roller från token eller system, kundidentitet över portaler m.fl.) blockerar inte Fas 0–2.
- Officiella `minio/minio`-images går inte att dra anonymt just nu; compose använder `cleanstart/minio` (samma MinIO-binär). Byt tillbaka när Docker Hub tillåter det.
