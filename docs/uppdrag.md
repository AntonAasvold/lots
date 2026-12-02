# Uppdragslista

Specens åtta faser nedbrutna i uppdrag. Ett uppdrag = en branch = en PR. Ta dem i ordning; bocka av i samma PR som gör jobbet. Krav-ID:n pekar på `docs/SPEC.md`.

**Startprompt till agenten (Cursor eller Claude Code):**

> Läs `CLAUDE.md`, `docs/status.md` och `docs/uppdrag.md`. Ta nästa ej avbockade uppdrag. Föreslå en plan (filer, kontrakt, migreringar, tester) och vänta på mitt godkännande innan du skriver kod. Titta i `../petvold` efter mönster att återanvända.

---

## Fas 0 – Grund och repo

- [x] **F0-01 Workspaces och verktyg.** Rot-`package.json` med npm workspaces (`modules/*`, `apps/*`), `tsconfig` strict, `node --test` med tsx, ESLint, `.node-version` 24. Ett trivialt test per workspace.
  *Klart när:* `npm install && npm run typecheck && npm run lint && npm test` är grönt.
- [x] **F0-02 Lokal miljö.** `compose.dev.yaml` med Postgres 18, Keycloak (importerad realm `lots`, klient för web och api, testanvändarna `admin`, `agent1`–`agent3`) och MinIO med bucket. `.env.example`.
  *Klart när:* `docker compose -f compose.dev.yaml up -d --wait` startar allt friskt och Keycloak ger en token för `agent1`.
- [x] **F0-03 Migreringar och scheman.** dbmate som i Petvold, `npm run migrate`, första migreringen skapar scheman `identity`, `customers`, `tickets`, `integrations` med var sin roll, samt tilläggen `pg_trgm`, `pgcrypto`, `unaccent`. Testdatabas för `test:db`.
  *Klart när:* migreringen körs mot tom databas och ett test verifierar att en modulroll inte kan läsa ett annat schema.
- [x] **F0-04 Appskal.** `apps/api` (Hono med `/healthz`, `/readyz`, `X-Request-Id`, JSON-loggar), `apps/worker` (startar, loggar, stänger snyggt), `apps/web` (Vite + Lit, en tom `tk-app`). `npm run dev` startar alla tre.
  *Klart när:* `curl localhost:<port>/readyz` svarar 200 när databasen nås och 503 när den inte gör det (test).
- [x] **F0-05 Containrar och CI.** Dockerfiles för `api`, `worker`, `web` (Caddy) och migreringsjobbet. GitHub Actions: typecheck, lint, test, test:db mot Postgres-tjänst, contracts:lint (tom stub ok). Images till GHCR vid merge till `main`.
  *Klart när:* CI är grön på en PR och images byggs lokalt med `docker build`.
- [x] **F0-06 ADR:er.** 0001 modulgränser, 0002 kontrakt först, 0003 autentisering (OIDC för agenter, API-nycklar för externa), 0004 händelser (outbox + CloudEvents). Kortfattat, med hänvisning till Petvolds motsvarigheter.
  *Klart när:* fyra ADR:er med status Beslutad efter Antons granskning.

## Fas 1 – Datamodell och domän

- [x] **F1-01 Identity och customers.** Migreringar för `identity.agents`, `groups`, `group_members`, `customers.customers` (unik på `api_client_id, external_ref`). Id-generator med prefix i en gemensam modul.
- [x] **F1-02 Tickets-tabeller.** `tickets.tickets` (sekvens för `number` från 10001), `messages`, `attachments`, `ticket_events`, `notifications`, `outbox`, enums (TCK-01–03, MSG-01–03). Index för köer (NFR-07). Triggers för `updated_at`, `search` och `NOTIFY ticket_changed`. Rollen saknar UPDATE/DELETE på `messages` och `ticket_events`.
- [x] **F1-03 Integrations-tabeller.** `api_clients`, `webhook_endpoints`, `webhook_deliveries`, `inbox`, `idempotency_keys`, `integrations.outbox`.
- [x] **F1-04 Kundvyer.** `customer_tickets` med kundvänlig status och `customer_messages` utan interna meddelanden (NFR-03).
  *Klart när:* test visar att ett internt meddelande aldrig syns i vyn (MSG-02).
- [x] **F1-05 Domänkod för ärenden.** Ren statusmaskin (TCK-02), kundsvar återöppnar (MSG-06), `first_response_at` (MSG-07), stängt kan ej återöppnas (TCK-09). Inga beroenden på databas.
  *Klart när:* enhetstester täcker alla tillåtna och minst tre otillåtna övergångar.
- [x] **F1-06 Repository och transaktion.** Skrivväg som i en transaktion gör ändringen + `ticket_events` + outbox (INT-01, NFR-10).
  *Klart när:* test visar att en fel i outbox-skrivningen rullar tillbaka ändringen.
- [x] **F1-07 Policyfunktioner.** `canReadTicket`, `canUpdateTicket` m.fl. per aktörstyp (agent, admin, integration, customer) (NFR-01).
  *Klart när:* test: agent utan grupp ser inga ärenden; integrationsklient ser bara egna (INT-05).
- [x] **F1-08 Seed.** `npm run seed`: 1 admin, 3 agenter, 2 grupper, 1 API-klient, 20 kunder, 100 ärenden med meddelanden. Påhittat.

## Fas 2 – Agent-API och inloggning

- [x] **F2-01 Kontrakt agent-API.** `contracts/agent.yaml` med alla endpoints i SPEC; gemensamma delar (Problem, paginering) i delad fil. `contracts:lint` på riktigt.
- [x] **F2-02 OIDC-middleware.** Validering mot issuerns JWKS, agentuppslag på `issuer + subject`, skapa agent vid första inloggning, `GET /me`.
  *Klart när:* integrationstest med riktig Keycloak-token; fel issuer och utgången token ger 401.
- [x] **F2-03 Ärenden: lista och läsa.** `GET /tickets` med köer, filter, sortering, sök och cursor (WRK-01–03), `GET /tickets/{number}`, `GET /tickets/{number}/events`.
- [x] **F2-04 Ärenden: skriva.** `POST /tickets` (TCK-04), `PATCH /tickets/{number}` (TCK-05, TCK-06), `POST /messages` publikt/internt, Idempotency-Key.
- [x] **F2-05 Kunder och notiser.** `GET /customers`, `/customers/{id}`, `GET/PATCH /notifications` (WRK-06).
- [x] **F2-06 SSE.** `GET /stream` fed av `LISTEN/NOTIFY`, filtrerat på agentens grupper (WRK-04).
  *Klart när (fas):* integrationstester täcker hela ärendeflödet via API:t med token från Keycloak.

## Fas 3 – Handläggarapp

- [x] **F3-01 Skal.** Routing, design tokens, `tk-app`/`tk-sidebar`/`tk-topbar`, `sv.ts`, OIDC Authorization Code + PKCE.
- [x] **F3-02 Dataskikt.** Typad klient genererad från `agent.yaml`, SSE-prenumeration, cache som uppdateras av händelser.
- [x] **F3-03 Kölista.** `tk-ticket-list`, `tk-filter-bar`, `tk-search`, realtid, `j`/`k`.
- [x] **F3-04 Ärendevy.** Tråd med publikt/internt åtskilt, `tk-composer` med växel, sidopanel, tidslinje, genvägar `r`/`i`/`a`/`s`/`Ctrl+Enter`.
- [x] **F3-05 Nytt ärende och kundvy.** `/tickets/new` med kundsök/ny kund, `/customers/:id`.
- [x] **F3-06 E2E.** Playwright: skapa → svara → lös → stäng; andra agenten ser ändringen live.

## Fas 4 – Integrations-API

- [x] **F4-01 Kontrakt** `contracts/api.yaml`.
- [x] **F4-02 API-nycklar.** Format `tk_live_<prefix>_<hemlighet>`, SHA-256-hash, scopes, `last_used_at`, rate limit 60/min (NFR-04, NFR-06).
- [x] **F4-03 Idempotens.** Middleware med `idempotency_keys`: samma nyckel + body → samma svar, annan body → 409.
- [x] **F4-04 Endpoints.** Skapa med kund-upsert och `external_ref` (AUT-01), lista, läsa (interna bara med `tickets:internal`), patch, meddelanden, händelser.
- [x] **F4-05 Bilagor.** Lagringsgränssnitt med S3/MinIO- och Azure Blob-implementation, signerade URL:er 10 min, max 25 MB, tillåtna MIME (MSG-05, NFR-05).
- [x] **F4-06 Admin: API-klienter.** Endpoints + vy; nyckeln visas en gång (INT-02).
  *Klart när (fas):* samma `external_ref` två gånger ger ett ärende; en klient kan aldrig läsa en annan klients ärende (NFR-02).

## Fas 5 – Kund-API

- [x] **F5-01 Kontrakt** `contracts/customer.yaml`.
- [x] **F5-02 Endpoints** som bara läser via kundvyerna; kundsvar utlöser MSG-06 och notis.
- [x] **F5-03 Testportal.** Enkelt skript eller statisk sida som simulerar en extern portal.
  *Klart när (fas):* tester visar att interna meddelanden och fält aldrig syns.

## Fas 6 – Händelser och webhooks

- [x] **F6-01 AsyncAPI-kontrakt** för de sex händelsetyperna.
- [x] **F6-02 Outbox-relä** i workern: läser outboxen, skapar `webhook_deliveries`.
- [x] **F6-03 Leverans.** HMAC-signering, omförsök enligt schema, leveranslogg (INT-03, INT-04).
- [x] **F6-04 Admin: webhooks** och leveranslogg i API och UI.
- [x] **F6-05 Schemalagda jobb.** Auto-stängning efter 7 dagar (TCK-08), rensning av idempotensnycklar.
  *Klart när (fas):* testmottagare får korrekt signerade händelser; nedstängd mottagare får omförsök enligt schemat.

## Fas 7 – Drift: Proxmox och Azure

- [x] **F7-01 `deploy/demo/`** som i Petvold: compose med Caddy, Cloudflare Tunnel, `setup.sh`, `reset.sh`, nattlig `pg_dump` till TrueNAS.
- [x] **F7-02 `deploy/azure/`** Bicep: Container Apps, migreringsjobb, Postgres Flexible Server, Blob, Key Vault, managed identity.
- [x] **F7-03 Pipeline** med OIDC-federation mot Azure: migreringsjobb, sedan ny revision.
- [x] **F7-04 Prestanda och tillgänglighet.** 100 000 ärenden under 300 ms (NFR-07), WCAG-genomgång (NFR-08).

---

## Backlog (när det passar)

Inte bundet till aktuell fas; plockas in där det gör minst friktion i roadmapen.

- [x] **UI: tilldela annan handläggare (TCK-05).** Lista agenter i ärendets grupp (`GET /agent/v1/agents?group_id=`), väljare i ärendesidopanelen; behåll `a` = tilldela mig. Byt grupp i samma panel.
- [x] **UI: byt grupp (TCK-05).** `wa-select` för `group_id` i sidopanelen; rensar tilldelning vid byte.
- [x] **UI: mobilanpassning.** Drawer-meny under 800px, tap-vänlig kölista, fällbara ärendedetaljer, sticky composer.
