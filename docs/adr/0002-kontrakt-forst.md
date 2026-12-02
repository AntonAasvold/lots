# 0002. Kontrakt först

- Status: Föreslagen
- Datum: 2026-12-01

## Sammanhang

Lots har tre API-ytor (agent, integration, kund) plus webhooks. Utan gemensam sanning glider klienter, tester och implementation isär.

## Beslut

OpenAPI 3.1 per yta i `contracts/` och AsyncAPI för händelser. Kontraktet ändras före koden. Anrop valideras mot kontraktet i drift, och `contracts:lint` körs i CI. Fel som RFC 9457 problem+json. `Idempotency-Key` på alla POST. Cursor-paginering som `{ data, next_cursor }` (Lots-specen, inte Petvolds `{ items, nextCursor }`).

## Konsekvenser

Klienter och typer kan genereras från kontraktet. Varje kontraktsändring syns i PR. Kräver vana att börja i YAML.

## Alternativ

Kod först med genererat kontrakt: kontraktet blir en bieffekt och glider. GraphQL: onödig komplexitet för tre tydliga ytor.

## Källor

- Petvold ADR 0002 (API först)
- `docs/SPEC.md` (kontrakt och API-konventioner)
