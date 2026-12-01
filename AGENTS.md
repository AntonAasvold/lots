# Instruktioner för kodagenter

För Cursor, Codex och andra agenter som läser `AGENTS.md`. Samma regler som i [CLAUDE.md](CLAUDE.md), som är källan om de skiljer sig åt. Cursor läser dessutom reglerna i `.cursor/rules/`.

Lots är ett ärendehanteringssystem: en modulär monolit i TypeScript (Hono, Postgres 18) med tre API-ytor – agent-API för Lit-appen, integrations-API för källsystem och kund-API för externa portaler.

## Läs först

1. `docs/status.md` – var vi är och vad som är öppet.
2. `docs/uppdrag.md` – uppdragslistan. Ta nästa ej avbockade uppdrag.
3. `docs/SPEC.md` – kravspec med krav-ID:n.
4. `CLAUDE.md` – reglerna.

## Så arbetar du

- Föreslå en plan för uppdraget och vänta på godkännande innan du skriver kod.
- Ett uppdrag per branch och PR. Referera krav-ID:n i commits och testnamn.
- Kontrakt före kod. Domänlogik utan I/O. Behörighet i policyfunktioner.
- Kör `npm run typecheck`, `npm run lint` och `npm test` innan du säger att något är klart, och redovisa utfallet ärligt.
- Bocka av uppdraget och uppdatera `docs/status.md` i samma PR.
- Mergar aldrig. Är något oklart i specen: fråga.
