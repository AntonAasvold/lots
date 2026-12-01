# Lots – instruktioner för kodagenter

Gäller Claude Code direkt och Cursor via `AGENTS.md` och `.cursor/rules/`. Om de skiljer sig åt är den här filen källan.

## Projekt

Lots är ett enkelt ärendehanteringssystem. Full kravspec: `docs/SPEC.md`. Krav har ID:n (TCK-01, MSG-02, NFR-03 …) – referera till dem i commits, PR:er och testnamn.

Upplägget är kopierat från Petvold (github.com/AntonAasvold/petvold, lokalt `../petvold`). Återanvänd dess mönster för moduler, kontrakt, outbox, migreringar, CI och deploy innan du hittar på nya.

## Börja och sluta varje pass

1. Läs `docs/status.md`, `docs/uppdrag.md` och relevanta ADR i `docs/adr/`.
2. Ta nästa ej avbockade uppdrag i `docs/uppdrag.md`. Föreslå en plan och vänta på godkännande innan du skriver kod.
3. Avsluta med att bocka av uppdraget och uppdatera `docs/status.md` (gjort, nästa steg, öppet).

## Stack

- Node 24, TypeScript strict, npm workspaces, Hono, `node --test` med tsx
- Postgres 18, ett schema och en databasroll per modul; SQL-migreringar med dbmate, `pg` och ren SQL (som Petvold)
- OIDC: Keycloak lokalt/Proxmox, Entra ID i Azure
- Objektlagring: MinIO lokalt, Azure Blob i Azure
- Lit 3 + Vite i `apps/web`
- Containrar: `api`, `worker`, `web`; images på GHCR

## Kommandon (etableras i Fas 0)

- `docker compose -f compose.dev.yaml up -d` – Postgres, Keycloak, MinIO
- `npm run migrate` / `npm run seed`
- `npm run dev` – api, worker och web
- `npm test` / `npm run test:db` / `npm run lint` / `npm run typecheck` / `npm run contracts:lint`

## Regler

- Kontraktet (OpenAPI/AsyncAPI i `contracts/`) ändras först, koden sedan.
- Moduler läser aldrig varandras tabeller; de pratar via API eller händelser.
- Varje ändring skriver ändring, `ticket_events` och outbox i samma transaktion.
- Kund-API:t läser bara via vyerna `customer_tickets` och `customer_messages`.
- Integrations- och kund-API filtrerar alltid explicit på `api_client_id` och `customer_id`. Annan klients resurs ger 404, inte 403.
- Behörighet avgörs i policyfunktioner per modul (`canReadTicket(actor, ticket)` …), aldrig i route-handlers eller frontend.
- Statusövergångar och domänregler ligger i domänkod utan I/O, inte i triggers.
- Fel som `application/problem+json`, `Idempotency-Key` på alla POST, cursor-paginering `{ data, next_cursor }`.
- Databas: bara nya framåtmigreringar, aldrig ändring av en körd migrering. Bara Postgres-tillägg som finns i Azure Flexible Server (`pg_trgm`, `pgcrypto`, `unaccent`).
- All konfiguration via miljövariabler; inget tillstånd i containrarna.
- Kod, API, händelser och databas på engelska; dokumentation, ADR och commit-meddelanden på svenska. UI-texter på svenska i `apps/web/src/i18n/sv.ts`.
- Exempeldata är påhittade. Inga riktiga namn, personnummer eller e-postadresser.
- Inga hemligheter i repot; `.env.example` visar vilka variabler som finns.
- Tester täcker det nya, inklusive minst ett fel- eller gränsfall. Kör typecheck, lint och tester innan du säger att något är klart.

## Arbetssätt

- En fas i taget enligt `docs/uppdrag.md`. Föreslå plan först.
- Små PR:er, en sak i taget; Anton granskar och mergar. Agenten mergar aldrig.
- Nya beroenden motiveras i PR-beskrivningen.
- Beslut som är svåra att ändra skrivs som ADR i `docs/adr/` (mall: `0000-mall.md`).
- Är specen oklar eller motsägelsefull: stanna och fråga, gissa inte. Lägg frågan under Öppet i `docs/status.md`.
