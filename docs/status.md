# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 33)

**Gjort**
- F4-03: Idempotens för integrations-API – `Idempotency-Key` krävs på POST, lagras i `integrations.idempotency_keys` (samma nyckel+body → replay, annan body → 409).

**Nästa steg**
1. Merga öppna PR:er (inkl. F4-02 #31 och F4-03).
2. F4-04 Endpoints (tickets/messages/…).

**Öppet**
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
- Response i `integrations.idempotency_keys` lagrar `{ status_code, body }` i jsonb (SPEC saknar separat status-kolumn).
