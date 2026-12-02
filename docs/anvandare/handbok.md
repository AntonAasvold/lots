# Lots – användarhandbok

Lots är ärendehantering för handläggare. Du loggar in med organisationens konto (Keycloak lokalt, Entra ID i drift).

## Kom igång

1. Öppna webben (lokalt `http://127.0.0.1:5173`).
2. Välj **Logga in** och ange dina uppgifter.
3. Du landar i kön **Mina öppna**.

| Användare | Lösenord | Roll (lokalt) |
| --- | --- | --- |
| `agent1` | `agent1` | Handläggare |
| `agent2` | `agent2` | Handläggare |
| `agent3` | `agent3` | Handläggare |
| `admin` | `admin` | Administratör |

## Sidomeny och köer

| Meny | Innehåll |
| --- | --- |
| Mina öppna | Ärenden tilldelade dig som inte är lösta/stängda |
| Otilldelade | Saknar handläggare |
| Väntar på kund | Status väntar på kund |
| Alla i mina grupper | Alla ärenden i dina grupper |
| Nyligen lösta | Nyligen lösta eller stängda |
| Nytt ärende | Skapa ärende med kundsök |
| Dokumentation | Den här handboken + länkar till API-spec |

Filtrera på status och prioritet. Sök i topprankfältet. Navigera listan med `j` / `k`.

## Ärende

Öppna ett ärende från listan. Tråden visar publika och interna meddelanden åtskilt.

| Genväg | Handling |
| --- | --- |
| `r` | Skriv publikt svar |
| `i` | Skriv intern notering |
| `Ctrl+Enter` | Skicka meddelande |
| `a` | Tilldela dig själv |
| `s` | Nästa tillåtna status |
| `Shift+s` | Fokusera statuslistan |

- Interna meddelanden syns bara för handläggare, aldrig för kundportaler.
- Status följer tillåtna övergångar (till exempel stängt kan inte återöppnas).
- Ändringar syns live för andra handläggare via SSE.

## Nytt ärende

1. Välj **Nytt ärende** i sidomenyn.
2. Sök befintlig kund eller skapa en ny.
3. Fyll i ämne, prioritet och valfri grupp.
4. Spara – ärendet får ett löpnummer och hamnar i kön.

## Kunder

Öppna en kund via länken i ärendet för att se kundens ärenden och kontaktuppgifter.

## API för integrationer

Källsystem anropar `/api/v1` med API-nyckel:

```http
Authorization: Bearer tk_live_<prefix>_<hemlighet>
```

| Resurs | Adress |
| --- | --- |
| Interaktiv API-referens (Scalar) | [/docs](/docs) |
| Integrations OpenAPI | [/api/v1/openapi.json](/api/v1/openapi.json) |
| Kund OpenAPI | [/customer/v1/openapi.json](/customer/v1/openapi.json) |
| Agent OpenAPI | [/agent/v1/openapi.json](/agent/v1/openapi.json) |
| Webhook AsyncAPI | [/contracts/events.yaml](/contracts/events.yaml) |
| Testportal (lokal demo) | [/portal](/portal) |

- Rate limit: 60 anrop per minut och klient (svar `429` med `Retry-After`).
- Alla **POST** kräver headern `Idempotency-Key` (samma nyckel + samma body ger samma svar; annan body → `409`).
- Klienten ser bara egna ärenden; annan klients resurs ger `404`.
- Seedad demonyckel (endast lokalt) skrivs ut av `npm run seed`, t.ex. `tk_live_seed_lotsdemo-secret-value`.
- Verifiera nyckeln med `GET /api/v1/whoami`.
- Ärenden: `GET/POST /api/v1/tickets`, `GET/PATCH /api/v1/tickets/{id}`, meddelanden och händelser under samma resurs.
- Bilagor: `POST /api/v1/tickets/{id}/attachments` ger en signerad uppladdnings-URL (max 25 MB, tillåtna MIME). Filen går direkt till objektlagringen, inte via API:t.

## Kund-API och testportal

Externa portaler anropar `/customer/v1` med API-nyckel (scope `customer`) och kundens `external_ref` i path. Svaren går via kundvyerna – aldrig interna meddelanden, tilldelning eller grupp.

Lokalt: öppna [/portal](/portal) eller kör `npm run portal:demo` (seed-nyckel + t.ex. `cust-001`).

## Webhooks

Workern skickar CloudEvents till registrerade endpoints med headern
`X-Signature: t=<unix>,v1=<hex>` (HMAC-SHA256 över `t + "." + body`).
Misslyckade leveranser försöks om efter 1 min, 5 min, 30 min, 2 h och 12 h;
därefter markeras de som misslyckade. AsyncAPI: [/contracts/events.yaml](/contracts/events.yaml).

## Admin: API-klienter

Som admin: **Admin → API-klienter** i sidomenyn. Skapa klient med namn, scopes och valfri standardgrupp. Nyckeln (`tk_live_…`) visas **en gång** – spara den direkt.

## Behörighet

- Handläggare ser ärenden i sina grupper eller där de är tilldelade.
- Admin ser allt och kan skapa API-klienter (nyckeln visas en gång).
- Integrationsklienter ser bara egna ärenden (fel klient → 404, inte 403).
