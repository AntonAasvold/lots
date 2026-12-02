# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 40)

**Gjort**
- F6-01: `contracts/events.yaml` (AsyncAPI 3.0, sex CloudEvents), lint + `/contracts/events.yaml`.

**Nästa steg**
1. Merga öppna PR:er (F4-02–F6-01).
2. F6-02 Outbox-relä i workern.

**Öppet**
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
- Bilagor skapas som `pending`; complete/`ready` saknas i kontraktet.
- Backlog: tilldela annan handläggare i UI (TCK-05).
