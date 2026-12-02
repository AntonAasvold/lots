# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 41)

**Gjort**
- F6-02: Worker-relä `tickets.outbox` → `webhook_deliveries` med CloudEvent-payload; migrering `0008` (payload + unik endpoint/event).

**Nästa steg**
1. Merga öppna PR:er (F4-02–F6-02).
2. F6-03 Webhook-leverans (HMAC, omförsök).

**Öppet**
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
- Bilagor skapas som `pending`; complete/`ready` saknas i kontraktet.
- Backlog: tilldela annan handläggare i UI (TCK-05).
