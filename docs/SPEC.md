# Lots – kravspec och implementationsplan

2026-11-09 · @Anton Pettersson

## Syfte och avgränsning

Vi bygger Lots, ett enkelt, modernt ärendehanteringssystem på Node.js och Postgres, enligt samma upplägg som Petvold, med en Lit-baserad PWA för handläggare. Ärenden skapas av handläggare i UI:t eller av andra system via API, och kunder interagerar med sina ärenden via externa portaler som anropar ett kund-API.

**Mål för v1**

- Handläggare kan skapa, prioritera, tilldela, kommentera och avsluta ärenden i ett snabbt webbgränssnitt.
- Externa system kan skapa och följa ärenden via ett stabilt, dokumenterat REST-API.
- Kunder kan via en extern portal se sina ärenden, svara och bifoga filer, utan att någonsin se interna anteckningar.
- Källsystem och portaler får händelser (webhooks) när något ändras.

**Utanför v1**

- E-post in och ut, chatt, telefoni och sociala kanaler.
- Egen kundinloggning; kundens identitet ägs av den externa portalen.
- SLA-motor, makron, kunskapsbas, avancerad rapportering och flerspråkigt UI. Datamodellen ska dock inte stänga dörren för dessa.

## Aktörer och kanaler

Systemet har tre vägar in: handläggarens UI, integrations-API:t och kund-API:t. Kunden loggar aldrig in i systemet.

| Aktör | Kanal | Autentisering | Kan |
| --- | --- | --- | --- |
| Admin | Lit-app | OIDC: Keycloak lokalt och på Proxmox, Microsoft Entra ID i Azure | Allt som agent + hantera grupper, användare, API-klienter, webhooks |
| Agent (handläggare) | Lit-app | OIDC (Keycloak/Entra ID) | Skapa, tilldela, kommentera, ändra status på ärenden i sina grupper |
| Integrationsklient (källsystem) | Integrations-API | API-nyckel per klient | Skapa ärenden, läsa status, lägga till meddelanden, ta emot webhooks |
| Kundportal | Kund-API | API-nyckel per klient + kund-referens | Lista kundens ärenden, läsa publika meddelanden, svara, bifoga, stänga |
| Kund (slutanvändare) | Via kundportalen | Ägs av portalen | Det portalen exponerar |

En och samma API-klient kan ha båda rollerna (integration och kundportal) via scopes på nyckeln.

## Funktionella krav

Kraven har ID:n så att Claude Code, commits och tester kan referera till dem. Prioritet: **M** = måste i v1, **B** = bör i v1, **S** = senare.

### Ärenden (TCK)

| ID | Krav | Prio |
| --- | --- | --- |
| TCK-01 | Ett ärende har ärendenummer (löpande, läsbart, t.ex. 10042), ämne, beskrivning, status, prioritet, grupp, tilldelad agent, kund, källa och tidsstämplar. | M |
| TCK-02 | Status: `new`, `open`, `pending_customer`, `pending_internal`, `resolved`, `closed`. Tillåtna övergångar definieras centralt. | M |
| TCK-03 | Prioritet: `low`, `normal`, `high`, `urgent`. | M |
| TCK-04 | Agent kan skapa ärende i UI och välja kund (befintlig eller ny), grupp och prioritet. | M |
| TCK-05 | Agent kan tilldela ärende till sig själv eller annan agent i gruppen, och byta grupp. | M |
| TCK-06 | Ärenden kan ha taggar. | B |
| TCK-07 | Ärenden kan bära källsystemets egna fält i `metadata` (JSON) som visas läsbart i UI. | M |
| TCK-08 | `resolved` övergår automatiskt till `closed` efter konfigurerbart antal dagar (standard 7). | B |
| TCK-09 | Ett stängt ärende kan inte återöppnas; ett nytt kundsvar skapar ett nytt, länkat ärende. | B |

### Meddelanden och bilagor (MSG)

| ID | Krav | Prio |
| --- | --- | --- |
| MSG-01 | Varje ärende har en kronologisk tråd av meddelanden. | M |
| MSG-02 | Ett meddelande är antingen publikt (synligt för kund) eller internt (bara agenter). Interna meddelanden får aldrig exponeras via kund-API. | M |
| MSG-03 | Meddelanden har författartyp: `agent`, `customer`, `system`, `integration`. | M |
| MSG-04 | Meddelandetext lagras som Markdown (begränsad) och renderas säkert (sanerad HTML). | M |
| MSG-05 | Bilagor kan laddas upp av agent och kund; max 25 MB per fil, tillåtna MIME-typer konfigureras. | M |
| MSG-06 | Kundsvar på ärende i `pending_customer` sätter status till `open` och notifierar tilldelad agent. | M |
| MSG-07 | Första publika agentsvar sätter `first_response_at`. | B |

### Köer, sök och notiser (WRK)

| ID | Krav | Prio |
| --- | --- | --- |
| WRK-01 | Fördefinierade köer: Mina öppna, Otilldelade i mina grupper, Väntar på kund, Alla i mina grupper, Nyligen lösta. | M |
| WRK-02 | Filtrering på status, prioritet, grupp, agent, tagg, källa och datum; sortering på uppdaterad, skapad, prioritet. | M |
| WRK-03 | Fritextsök över ärendenummer, ämne, meddelandetext och kundnamn/e-post. | M |
| WRK-04 | Listor och ärendevy uppdateras i realtid när andra ändrar. | M |
| WRK-05 | Indikator när en annan agent har samma ärende öppet. | B |
| WRK-06 | Notiser i appen (klockikon) vid tilldelning, kundsvar och omnämnande. | B |
| WRK-07 | Sparade egna filter. | S |

### Automation (AUT)

| ID | Krav | Prio |
| --- | --- | --- |
| AUT-01 | Standardgrupp per API-klient för ärenden som skapas via API. | M |
| AUT-02 | Enkla regler: när ärende skapas med villkor (källa, metadata-fält, prioritet) → sätt grupp/prioritet/tagg. | B |
| AUT-03 | SLA (tid till första svar och lösning) per prioritet med varningar. | S |
| AUT-04 | Svarsmallar/makron. | S |

### Historik och integrationer (INT)

| ID | Krav | Prio |
| --- | --- | --- |
| INT-01 | Alla ändringar av ärenden loggas som händelser (vem, när, fält, gammalt, nytt) och visas som tidslinje i ärendevyn. | M |
| INT-02 | Admin kan skapa API-klienter med namn, scopes och standardgrupp; nyckeln visas en gång och lagras hashad. | M |
| INT-03 | Admin kan registrera webhook-mottagare per API-klient med valda händelsetyper och signeringshemlighet. | M |
| INT-04 | Webhooks levereras med omförsök och exponentiell backoff; leveranslogg syns för admin. | M |
| INT-05 | Integrationsklient ser bara ärenden den själv skapat, om inget annat scope ges. | M |

### Administration (ADM)

| ID | Krav | Prio |
| --- | --- | --- |
| ADM-01 | Admin hanterar användare (bjuda in, roll, inaktivera) och grupper med medlemmar. | M |
| ADM-02 | Admin hanterar taggar och tillåtna bilagetyper. | B |
| ADM-03 | Enkel statistik: öppna per grupp, skapade/lösta per vecka, median tid till första svar. | S |

## Icke-funktionella krav

| ID | Område | Krav |
| --- | --- | --- |
| NFR-01 | Säkerhet | All behörighet avgörs i API:t av centrala policyfunktioner per modul. Frontend och externa system når aldrig databasen direkt. |
| NFR-02 | Säkerhet | Varje fråga från integrations- och kund-API filtreras explicit på API-klient och kund; tester visar att andra klienters data aldrig returneras. |
| NFR-03 | Säkerhet | Kunddata läses enbart via vyerna `customer_tickets` och `customer_messages`, som filtrerar bort interna meddelanden och fält i databasen. |
| NFR-04 | Säkerhet | API-nycklar lagras som SHA-256-hash med prefix för identifiering; webhooks signeras med HMAC-SHA256. |
| NFR-05 | Säkerhet | Bilagor i privat objektlagring (MinIO lokalt, Azure Blob i Azure); åtkomst endast via kortlivade signerade URL:er. |
| NFR-06 | Säkerhet | Rate limiting per API-klient (standard 60 anrop/minut). |
| NFR-07 | Prestanda | Kölistor och sök svarar under 300 ms vid 100 000 ärenden; index på alla filterkolumner. |
| NFR-08 | Tillgänglighet | UI uppfyller WCAG 2.1 AA: tangentbordsnavigering, fokusmarkering, kontrast. |
| NFR-09 | GDPR | Data lagras i EU (egen hårdvara eller Azure-region i EU). Kunddata kan raderas eller anonymiseras per kund. Retention för stängda ärenden är konfigurerbar. |
| NFR-10 | Spårbarhet | Alla ändringar loggas i `ticket_events`; strukturerade JSON-loggar med request-id; API-anrop loggas med klient, endpoint och status. |
| NFR-11 | Drift | Samma container-images lokalt, på Proxmox och i Azure Container Apps. Konfiguration enbart via miljövariabler. Databasmigrationer bara framåt, aldrig ändring av en körd migration. |
| NFR-12 | Kvalitet | TypeScript strict. Kontrakt först: OpenAPI 3.1 och AsyncAPI ändras före koden, anrop valideras mot kontraktet och en kontraktslint körs i CI. Tester täcker minst ett fel- eller gränsfall per ny funktion. |
| NFR-13 | Språk | UI på svenska i v1 med alla texter samlade; kod, API, händelser och databas på engelska; dokumentation och ADR på svenska. |

## Arkitektur och teknikval

Systemet följer Petvolds upplägg: en modulär monolit i TypeScript med Hono, en Postgres-databas med ett schema per modul, och samma container-images lokalt, på Proxmox och i Azure Container Apps. All trafik, från handläggarappen, källsystem och kundportaler, går genom API-containern; ingen klient når databasen direkt.

API:t har tre ytor med var sin autentisering: OIDC-token för handläggare, API-nyckel för källsystem och API-nyckel plus kundreferens för portaler. Workern publicerar händelser från outboxen som webhooks tillbaka till källsystem och portal.

| Del | Val | Motivering |
| --- | --- | --- |
| Runtime | Node LTS, TypeScript strict, npm workspaces | Som Petvold (ADR 0003) |
| HTTP | Hono | Lätt, typat, samma som Petvold |
| Struktur | Modulär monolit: `tickets`, `customers`, `integrations` (API-klienter, webhooks), `identity` (agenter, grupper) | Varje modul har eget kontrakt, eget databasschema och egen databasroll; moduler pratar via API eller händelser (som Petvold ADR 0001) |
| Kontrakt | OpenAPI 3.1 per yta, AsyncAPI för händelser; anrop valideras mot kontraktet, kontraktslint i CI | Kontrakt före kod (som Petvold ADR 0002) |
| Databas | Postgres 18 (container hemma, Azure Database for PostgreSQL Flexible Server i Azure) | Relationsdata, transaktioner, FTS |
| Migrationer | SQL-migrationer, körs som eget engångsjobb före start | Samma steg hemma och i Azure |
| Händelser | Outbox i samma transaktion, relä i workern, CloudEvents | Inga tappade händelser (som Petvold ADR 0008) |
| Auth (agenter) | OIDC: Keycloak lokalt och på Proxmox, Entra ID i Azure | Samma kod, olika issuer via miljövariabler |
| Auth (externa) | API-nycklar per klient med scopes | Enkelt för integratörer |
| Realtid | Postgres `LISTEN/NOTIFY` → Server-Sent Events från API:t | Ingen extra tjänst |
| Fillagring | S3-kompatibelt gränssnitt: MinIO lokalt, Azure Blob i Azure | Signerade URL:er, ingen fil passerar API:t |
| Sök | Postgres FTS (`tsvector`, svensk konfiguration) + `pg_trgm` | Inget externt sökindex |
| Frontend | Lit 3 + TypeScript + Vite, PWA, serverad av Caddy | Webbkomponenter, liten bundle |
| Test | `node --test` med tsx, integrationstester mot Postgres i container, Playwright för E2E | Som Petvold |
| CI/CD | GitHub Actions: typkontroll, test, kontraktslint; images till GHCR vid merge till `main` | Samma pipeline som Petvold |

## Datamodell

Varje modul har ett eget schema och en egen databasroll: `identity`, `customers`, `tickets` och `integrations`. Id:n är text med typprefix som i Petvold (`agt_`, `grp_`, `cus_`, `tkt_`, `msg_`, `att_`, `cli_`, `whk_`), tider är `timestamptz`. Referenser mellan moduler är id utan främmande nyckel.

| Tabell | Viktiga kolumner | Kommentar |
| --- | --- | --- |
| `identity.agents` | `id`, `issuer`, `subject` (från OIDC-token), `display_name`, `email`, `role` (`admin`/`agent`), `active` | Skapas vid första inloggning eller av admin |
| `identity.groups` | `id`, `name`, `description`, `active` | Köer/team |
| `identity.group_members` | `group_id`, `agent_id` | PK på båda |
| `customers.customers` | `id`, `api_client_id` (nullable), `external_ref`, `name`, `email`, `phone`, `metadata jsonb` | Unik på (`api_client_id`, `external_ref`) |
| `tickets.tickets` | `id`, `number bigint` (sekvens), `subject`, `description`, `status`, `priority`, `group_id`, `assignee_id`, `customer_id`, `source` (`ui`/`api`/`portal`), `api_client_id`, `external_ref`, `metadata jsonb`, `tags text[]`, `created_by`, `created_at`, `updated_at`, `first_response_at`, `resolved_at`, `closed_at`, `search tsvector` | Unik på (`api_client_id`, `external_ref`) där ej null |
| `tickets.messages` | `id`, `ticket_id`, `body`, `internal bool`, `author_type`, `author_id`, `created_at` | Append-only |
| `tickets.attachments` | `id`, `ticket_id`, `message_id`, `storage_key`, `filename`, `mime_type`, `size_bytes`, `status` (`pending`/`ready`), `uploaded_by_type`, `created_at` | Filen ligger i objektlagringen |
| `tickets.ticket_events` | `id bigint`, `ticket_id`, `type`, `actor_type`, `actor_id`, `data jsonb` (fält, gammalt, nytt), `created_at` | Append-only historik |
| `tickets.notifications` | `id`, `agent_id`, `ticket_id`, `type`, `read_at`, `created_at` | In-app-notiser |
| `<modul>.outbox` | `id`, `type`, `subject`, `data jsonb`, `created_at`, `published_at` | En per modul, skrivs i samma transaktion som ändringen |
| `integrations.api_clients` | `id`, `name`, `key_prefix`, `key_hash`, `scopes text[]` (`tickets:write`, `tickets:read`, `tickets:internal`, `customer`), `default_group_id`, `active`, `last_used_at` | Nyckeln visas en gång |
| `integrations.webhook_endpoints` | `id`, `api_client_id`, `url`, `secret`, `event_types text[]`, `active` | Per klient |
| `integrations.webhook_deliveries` | `id`, `endpoint_id`, `event_id`, `status`, `attempts`, `next_attempt_at`, `last_response_code`, `last_error` | Leveranslogg |
| `integrations.inbox` | `consumer`, `event_id`, `processed_at` | Idempotens för konsumenter |
| `integrations.idempotency_keys` | `api_client_id`, `key`, `request_hash`, `response jsonb`, `created_at` | Rensas efter 24 h |

**Enums:** `ticket_status`, `ticket_priority`, `author_type`, `ticket_source`.

**Domänlogik och databas**

- Statusövergångar, kundsvar som återöppnar (MSG-06) och `first_response_at` hanteras i domänkoden i modulen `tickets`, inte i triggers. Det gör logiken testbar utan databas.
- Varje ändring skriver i samma transaktion: själva ändringen, en rad i `ticket_events` och en händelse i `tickets.outbox`.
- `search` uppdateras av en trigger från ämne, beskrivning och meddelanden (svensk FTS-konfiguration). Samma trigger skickar `NOTIFY ticket_changed` för realtid.
- `updated_at` sätts av trigger.

**Vyer för kund-API**

- `tickets.customer_tickets`: ärendefält som får visas för kund, med kundvänlig status (`received`, `in_progress`, `awaiting_customer`, `closed`).
- `tickets.customer_messages`: bara `internal = false`, med agentens visningsnamn men inget annat om agenten.

**Behörighetsprinciper**

- Behörighet avgörs i API:t av policyfunktioner per modul, t.ex. `canReadTicket(actor, ticket)`, och testas separat.
- Agent: ärenden där `group_id` är en av agentens grupper eller `assignee_id` är agenten. Admin: allt.
- Integrationsklient: bara ärenden med egen `api_client_id`, om inte scope säger annat.
- Kundportal: bara via kundvyerna, filtrerat på klient och kund.
- Databasrollerna har inga `UPDATE`- eller `DELETE`-rättigheter på `messages` och `ticket_events`.
- RLS kan läggas till senare som ett andra skydd, men är inte en förutsättning i v1.

## API-specifikation

En API-container med tre ytor, var och en med eget OpenAPI 3.1-kontrakt i `contracts/`: agent-API (`/agent/v1`, för Lit-appen), integrations-API (`/api/v1`) och kund-API (`/customer/v1`). Kontrakten ändras före koden, anrop valideras mot dem i drift, och de publiceras på `GET /<yta>/openapi.json`.

### Gemensamt

- **Autentisering:** `Authorization: Bearer tk_live_<prefix>_<hemlighet>`. Prefix slås upp, hemligheten jämförs mot hash, scopes kontrolleras per endpoint.
- **Idempotens:** alla `POST` accepterar `Idempotency-Key`. Samma nyckel + samma body inom 24 h ger samma svar; samma nyckel + annan body ger `409`.
- **Paginering:** cursor-baserad, `?limit=` (max 100) och `?cursor=`; svar `{ data: [...], next_cursor }`.
- **Fel:** RFC 9457 Problem Details: `{ type, title, status, detail, request_id, errors? }`.
- **Statuskoder:** `200`, `201`, `400` valideringsfel, `401`, `403` scope saknas, `404` (även när resursen finns men tillhör annan klient/kund), `409`, `413`, `422`, `429`.
- **Spårning:** varje svar har `X-Request-Id`.
- **Ärende-id:** externa anrop använder ärendets `id` (uuid) eller `number`.

### Agent-API (`/agent/v1`)

Autentisering med OIDC-bearer-token från Keycloak eller Entra ID; API:t validerar token mot issuerns JWKS och slår upp agenten på `issuer` + `subject`. Lit-appen använder Authorization Code-flöde med PKCE.

| Metod och path | Beskrivning |
| --- | --- |
| `GET /me` | Inloggad agent, roller och grupper |
| `GET /tickets` | Köer och filter enligt WRK-01–03, cursor-paginering |
| `POST /tickets` | Skapa ärende (TCK-04) |
| `GET /tickets/{number}` | Ärende med alla meddelanden, bilagor och sidopanelens data |
| `PATCH /tickets/{number}` | Status, prioritet, grupp, tilldelning, taggar |
| `POST /tickets/{number}/messages` | Publikt svar eller intern anteckning |
| `POST /tickets/{number}/attachments` | Signerad uppladdnings-URL |
| `GET /tickets/{number}/events` | Tidslinje |
| `GET /customers`, `GET /customers/{id}` | Kundsök och kundvy |
| `GET /stream` | Server-Sent Events: ärendeändringar och notiser för agentens grupper |
| `GET/PATCH /notifications` | In-app-notiser |
| `/admin/*` | Agenter, grupper, API-klienter, webhooks, taggar (endast admin) |

### Integrations-API (`/api/v1`)

| Metod och path | Scope | Beskrivning |
| --- | --- | --- |
| `POST /tickets` | `tickets:write` | Skapa ärende. Body: `subject`, `description`, `priority?`, `group_id?`, `customer { external_ref, name?, email?, phone? }`, `external_ref?`, `metadata?`, `tags?`. Kund skapas eller uppdateras (upsert på `external_ref`). Samma `external_ref` igen → `200` med befintligt ärende. |
| `GET /tickets` | `tickets:read` | Lista klientens ärenden; filter `status`, `external_ref`, `updated_since`. |
| `GET /tickets/{id}` | `tickets:read` | Ärende med alla meddelanden, inklusive interna om scope `tickets:internal` finns. |
| `PATCH /tickets/{id}` | `tickets:write` | Uppdatera `priority`, `metadata`, `tags`, `status` (begränsade övergångar). |
| `POST /tickets/{id}/messages` | `tickets:write` | Lägg till meddelande (`body`, `internal?`). |
| `POST /tickets/{id}/attachments` | `tickets:write` | Begär uppladdning: `filename`, `mime_type`, `size_bytes` → `{ attachment_id, upload_url }` (signerad, 10 min). |
| `GET /tickets/{id}/events` | `tickets:read` | Händelselogg. |

### Kund-API (`/customer/v1`)

Portalens backend anropar med sin nyckel (scope `customer`) och anger kunden i path. Kunden skapas vid första anrop om den saknas.

| Metod och path | Beskrivning |
| --- | --- |
| `GET /customers/{ref}/tickets` | Kundens ärenden från vyn `customer_tickets`, filter `status`. |
| `POST /customers/{ref}/tickets` | Kunden skapar ärende: `subject`, `description`, `category?`, `metadata?`. |
| `GET /customers/{ref}/tickets/{id}` | Ärende + publika meddelanden + bilagor (signerade nedladdnings-URL:er). |
| `POST /customers/{ref}/tickets/{id}/messages` | Kundsvar (`body`). Utlöser MSG-06. |
| `POST /customers/{ref}/tickets/{id}/attachments` | Uppladdnings-URL som ovan. |
| `POST /customers/{ref}/tickets/{id}/close` | Kunden markerar ärendet som löst. |
| `PUT /customers/{ref}` | Uppdatera kundens namn och kontaktuppgifter. |

Svaren innehåller aldrig `internal`-meddelanden, `assignee_id`, interna taggar, grupp eller metadata som inte är märkt publik. Agent visas med visningsnamn.

**Senare, kundtoken:** `POST /customer/v1/customers/{ref}/token` ger en kortlivad JWT (15 min), signerad av API:t, med `customer_id` och `api_client_id` som claims. Då kan portalens frontend anropa kund-API:t och prenumerera på SSE direkt.

### Webhooks

- **Händelser (AsyncAPI, versionerade som i Petvold):** `ticket.created.v1`, `ticket.updated.v1`, `ticket.status_changed.v1`, `ticket.assigned.v1`, `message.created.v1` (bara publika, om inte klienten har `tickets:internal`), `ticket.closed.v1`.
- **Format:** CloudEvents 1.0 i JSON, `{ specversion, id, type, source, subject, time, data: { ticket, message?, changes? } }`, där `ticket` innehåller `external_ref` och kundens `external_ref`.
- **Kedja:** domänkoden skriver till `tickets.outbox` → reläet i workern läser och skapar `webhook_deliveries` för aktiva endpoints → leverans med omförsök.
- **Signering:** header `X-Signature: t=<unix>,v1=<hex HMAC-SHA256(secret, t + "." + body)>`; mottagaren avvisar äldre än 5 min.
- **Leverans:** minst en gång; mottagaren deduplicerar på CloudEvents-`id`. Omförsök efter 1 min, 5 min, 30 min, 2 h, 12 h, sedan markeras leveransen som misslyckad.

## Handläggargränssnitt

En Lit-PWA med layouten sidomeny (köer) + lista + ärendevy, där listan och ärendet syns sida vid sida på bred skärm och staplas på smal. Snabbhet och tangentbord prioriteras före visuell polish.

**Vyer**

| Vy | Route | Innehåll |
| --- | --- | --- |
| Inloggning | `/login` | E-post/lösenord, glömt lösenord, inbjudningsflöde |
| Kö/lista | `/queues/:queue` | Ärendelista med nummer, ämne, kund, status, prioritet, tilldelad, uppdaterad; filter och sök; realtid |
| Ärende | `/tickets/:number` | Rubrik och metadata, tråd (publikt/internt tydligt åtskilda), svarsruta med växel publikt/internt, bilagor, sidopanel (status, prioritet, grupp, agent, taggar, kund, källsystemets metadata), tidslinje |
| Nytt ärende | `/tickets/new` | Formulär med kundsök/ny kund, grupp, prioritet |
| Kund | `/customers/:id` | Kunduppgifter och kundens ärenden |
| Admin | `/admin/*` | Användare, grupper, API-klienter (skapa nyckel, visa en gång), webhooks och leveranslogg, taggar |

**Komponenter (prefix `tk-`)**

- Skal: `tk-app`, `tk-sidebar`, `tk-topbar`, `tk-notifications`.
- Lista: `tk-ticket-list`, `tk-ticket-row`, `tk-filter-bar`, `tk-search`.
- Ärende: `tk-ticket-view`, `tk-message-thread`, `tk-message`, `tk-composer`, `tk-attachment-list`, `tk-ticket-sidebar`, `tk-timeline`.
- Gemensamt: `tk-status-badge`, `tk-priority-badge`, `tk-user-picker`, `tk-customer-picker`, `tk-tag-input`, `tk-dialog`, `tk-toast`.

**Tangentbordsgenvägar:** `j`/`k` nästa/föregående ärende, `r` svara, `i` intern anteckning, `a` tilldela mig, `s` byt status, `/` sök, `Ctrl+Enter` skicka.

**Data i frontend:** ett tunt dataskikt (`src/data/`) med en typad klient genererad från agent-API:ts OpenAPI-kontrakt, en SSE-prenumeration för realtid och OIDC-inloggning (Authorization Code + PKCE). Komponenter anropar aldrig API:t direkt.

## Implementationsplan

Bygget sker i åtta faser, där varje fas avslutas med grön CI och något som går att köra. Ge Claude Code en fas i taget och be den börja med att föreslå en plan för fasen innan kod skrivs. Kopiera mönster från Petvold i stället för att uppfinna nya.

### Fas 0 – Grund och repo

- [ ] Eget repo med npm workspaces enligt repostrukturen nedan; TypeScript strict, `node --test` med tsx, ESLint.
- [ ] Lokal miljö med `compose.dev.yaml`: Postgres 18, Keycloak med importerad realm och testanvändare, MinIO.
- [ ] Migrationsverktyg och tomma scheman per modul med egna databasroller.
- [ ] Dockerfiles för `api`, `worker` och `web`; CI med typkontroll, tester och kontraktslint; images till GHCR vid merge till `main`.
- [ ] `CLAUDE.md`, `docs/SPEC.md`, `docs/status.md` och de första ADR:erna (modulgränser, kontrakt först, auth, händelser).

*Klart när:* `npm install && docker compose -f compose.dev.yaml up -d && npm test` fungerar på en ren maskin och CI är grön.

### Fas 1 – Datamodell och domän

- [ ] Migrationer för alla tabeller, enums, index, sekvens för ärendenummer och kundvyerna.
- [ ] Domänkod i modulen `tickets`: statusövergångar, kundsvar som återöppnar, `first_response_at`, händelser och outbox i samma transaktion.
- [ ] Policyfunktioner för behörighet per aktörstyp.
- [ ] Seed med påhittade data: 1 admin, 3 agenter, 2 grupper, 1 API-klient, 20 kunder, 100 ärenden.
- [ ] Tester: ogiltig statusövergång avvisas, interna meddelanden syns inte i kundvyerna, agent utan grupp ser inga ärenden.

*Klart när:* databasen byggs från noll med migrationerna och alla domän- och integrationstester passerar.

### Fas 2 – Agent-API och inloggning

- [ ] OpenAPI-kontrakt för agent-API:t först.
- [ ] OIDC-validering mot JWKS, agentuppslag på issuer + subject, roller från token eller databas.
- [ ] Endpoints för köer, ärenden, meddelanden, tilldelning, status och tidslinje.
- [ ] SSE-ström fed av `LISTEN/NOTIFY`.

*Klart när:* integrationstester täcker hela ärendeflödet via API:t med token från Keycloak.

### Fas 3 – Handläggarapp

- [ ] Lit + Vite-skal, routing, design tokens, OIDC-inloggning.
- [ ] Genererad API-klient och dataskikt med SSE.
- [ ] Kölista med filter, sortering, sök och realtid; ärendevy med tråd, svar publikt/internt, sidopanel och tidslinje; nytt ärende.

*Klart när:* en agent kan hantera ett ärende från skapande till stängt i UI:t och en annan agent ser ändringarna live. Playwright-test täcker flödet.

### Fas 4 – Integrations-API

- [ ] Kontrakt först; nyckelvalidering, scopes, rate limit, idempotens, `external_ref`-upsert.
- [ ] Bilagor via signerade uppladdnings-URL:er mot MinIO/Blob.
- [ ] Admin-vy för API-klienter.

*Klart när:* samma `external_ref` två gånger ger ett ärende, och en klient kan aldrig läsa en annan klients ärende.

### Fas 5 – Kund-API

- [ ] Kontrakt först; endpoints som bara läser via kundvyerna.
- [ ] En enkel testportal (skript eller statisk sida) som simulerar en extern portal.

*Klart när:* tester visar att interna meddelanden och fält aldrig syns, och att kundsvar sätter `open` och skapar notis.

### Fas 6 – Händelser och webhooks

- [ ] AsyncAPI-kontrakt; relä i workern som läser outboxen och publicerar CloudEvents.
- [ ] Webhook-leverans med signering, omförsök och leveranslogg; admin-vy.
- [ ] Schemalagda jobb i workern: auto-stängning (TCK-08), rensning av idempotensnycklar.

*Klart när:* en testmottagare får korrekt signerade händelser, och en nedstängd mottagare får omförsök enligt schemat.

### Fas 7 – Drift: Proxmox och Azure

- [ ] `deploy/demo/` som i Petvold: compose med Caddy, api, worker, web, Postgres, Keycloak, MinIO; `setup.sh` och `reset.sh`; exponering via Cloudflare Tunnel; nattlig `pg_dump` till TrueNAS.
- [ ] `deploy/azure/`: Bicep för Container Apps-miljö, appar, migrationsjobb, Postgres Flexible Server, Blob, Key Vault och managed identity.
- [ ] GitHub Actions med OIDC-federation mot Azure: kör migrationsjobb, sedan ny revision av `api` och `worker`.
- [ ] Prestandatest med 100 000 ärenden (NFR-07) och tillgänglighetsgenomgång (NFR-08).

*Klart när:* samma image-tag körs på Proxmox och i Azure, och en uppdatering i Azure är en enda pipeline-körning.

## Drift och containrar

Beslut 2026-12-01: vi återanvänder Petvolds upplägg och bygger utan Supabase. Samma images körs i compose på Proxmox och som Container Apps i Azure, utan VM.

| Komponent | Lokalt och Proxmox | Azure |
| --- | --- | --- |
| `api` (Hono) | Container i compose | Container App med extern ingress |
| `worker` (outbox-relä, webhooks, schemalagda jobb) | Container i compose | Container App utan ingress, minst 1 replika |
| `web` (Lit-build) | Caddy, som också terminerar TLS | Container App med Caddy, eller Static Web Apps |
| Migrationer | Engångscontainer före `api` | Container Apps Job, körs av pipelinen före ny revision |
| Postgres | Postgres 18-container med volym | Azure Database for PostgreSQL Flexible Server, privat nätverk |
| Inloggning | Keycloak-container | Microsoft Entra ID |
| Fillagring | MinIO-container | Azure Blob Storage |
| Hemligheter | `.env` | Key Vault + managed identity |
| Exponering | Cloudflare Tunnel | Container Apps ingress med eget domännamn |
| Backup | Nattlig `pg_dump` och snapshots till TrueNAS | Inbyggd PITR i Flexible Server |
| Images | GHCR | GHCR, eller Azure Container Registry |

**Regler för att det ska fungera på båda ställena**

- All konfiguration via miljövariabler: databas-URL, OIDC-issuer och audience, lagringens endpoint och bucket, Keycloak vs Entra påverkar bara issuer.
- Objektlagringen nås via ett eget litet gränssnitt med två implementationer (S3/MinIO och Azure Blob), valt med miljövariabel.
- Inget tillstånd i containrarna; filer i objektlagringen, allt annat i Postgres.
- Health- och readiness-endpoints (`/healthz`, `/readyz`) för båda plattformarna.
- Endast Postgres-tillägg som finns i Azure Flexible Server: `pg_trgm`, `pgcrypto`, `unaccent`. Schemalagda jobb körs i workern, inte i `pg_cron`.

**Kostnad i Azure** beror främst på Postgres-nivån och om `worker` har en replika igång dygnet runt; räkna fram den i Azures priskalkylator innan första driftsättning.

## Instruktioner till Claude Code

Exportera dokumentet som Markdown och lägg det i det nya repot som `docs/SPEC.md`. Lägg sedan nedanstående som `CLAUDE.md` i roten. Ge Claude Code tillgång till Petvold-repot också, så att den kan kopiera mönster därifrån. Starta varje session med en fas, t.ex. *"Läs docs/status.md, docs/SPEC.md och CLAUDE.md. Föreslå en plan för Fas 0 innan du skriver kod."*

**Repostruktur**

```
/
├─ CLAUDE.md
├─ docs/
│  ├─ SPEC.md
│  ├─ status.md
│  └─ adr/
├─ contracts/              OpenAPI (agent, api, customer) + AsyncAPI
├─ modules/
│  ├─ identity/            agenter, grupper, OIDC
│  ├─ customers/
│  ├─ tickets/             domän, policy, outbox, kundvyer
│  └─ integrations/        API-klienter, webhooks, relä
├─ apps/
│  ├─ api/                 Hono-server, tre ytor
│  ├─ worker/              relä, webhook-leverans, schemalagda jobb
│  └─ web/                 Lit + Vite PWA
├─ db/migrations/          per modul
├─ compose.dev.yaml
└─ deploy/
   ├─ demo/                Proxmox: compose, Caddyfile, setup.sh, reset.sh
   └─ azure/               Bicep
```

**Utkast till CLAUDE.md**

```markdown
# Lots – instruktioner för Claude Code

## Projekt
Lots är ett enkelt ärendehanteringssystem. Full kravspec: docs/SPEC.md. Krav har ID:n (TCK-01, MSG-02 …) – referera till dem i PR:er och tester.
Upplägget är kopierat från Petvold (github.com/AntonAasvold/petvold). Återanvänd dess mönster för moduler, kontrakt, outbox, CI och deploy innan du hittar på nya.

## Stack
- Node LTS, TypeScript strict, npm workspaces, Hono, node --test med tsx
- Postgres 18, ett schema och en databasroll per modul
- OIDC: Keycloak lokalt/Proxmox, Entra ID i Azure
- Objektlagring: MinIO lokalt, Azure Blob i Azure
- Lit 3 + Vite i apps/web
- Containrar: api, worker, web; images på GHCR

## Kommandon
- `docker compose -f compose.dev.yaml up -d` – Postgres, Keycloak, MinIO
- `npm run migrate` / `npm run seed`
- `npm run dev` – api, worker och web
- `npm test` / `npm run lint` / `npm run typecheck` / `npm run contracts:lint`

## Regler
- Kontraktet (OpenAPI/AsyncAPI) ändras först, koden sedan.
- Moduler läser aldrig varandras tabeller; de pratar via API eller händelser.
- Varje ändring skriver ändring, ticket_events och outbox i samma transaktion.
- Kund-API:t läser bara via vyerna customer_tickets och customer_messages.
- Integrations- och kund-API filtrerar alltid explicit på api_client_id och customer_id.
- Fel som problem+json, Idempotency-Key på alla POST, cursor-paginering.
- Databas: bara nya framåtmigreringar, aldrig ändring av en körd migration. Bara Postgres-tillägg som finns i Azure Flexible Server.
- All konfiguration via miljövariabler; inget tillstånd i containrarna.
- Kod, API, händelser och databas på engelska; dokumentation, ADR och commit-meddelanden på svenska. UI-texter på svenska i apps/web/src/i18n/sv.ts.
- Exempeldata är påhittade.
- Tester täcker det nya, inklusive minst ett fel- eller gränsfall. Kör typecheck, lint och tester innan du säger att något är klart.

## Arbetssätt
- Läs docs/status.md i början av varje pass och uppdatera den i slutet.
- En fas i taget enligt Implementationsplan i docs/SPEC.md. Föreslå plan först.
- Små PR:er, en sak i taget; Anton granskar och mergar.
- Beslut som är svåra att ändra skrivs som ADR i docs/adr/.
```

## Öppna frågor

Dessa påverkar detaljer men blockerar inte Fas 0–2.

- [ ] Ska handläggarnas roller och grupper hämtas från OIDC-token (Keycloak/Entra-grupper) eller hanteras i systemet?
- [ ] Ska en kund kunna ha ärenden från flera portaler, dvs. behövs en gemensam kundidentitet över API-klienter?
- [ ] Vilka metadata-fält från källsystemen ska vara synliga för kund?
- [ ] Behövs kategorier eller ärendetyper med egna fält, eller räcker taggar + metadata?
- [ ] Retentionstid för stängda ärenden och bilagor?
- [ ] Ska kunden kunna återöppna ett löst (inte stängt) ärende, eller alltid skapa nytt?
- [ ] Ska webhooks till portalen även triggas av interna händelser (t.ex. tilldelning), eller bara publika?

**Senare versioner:** SLA-motor, svarsmallar, kunskapsbas, statistikdashboard, e-postkanal, kundtoken för direktanrop från portalens frontend, flerspråkigt UI.
