# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 42)

**Gjort**
- F6-03: Webhook-leverans med `X-Signature` HMAC, omförsök 1m/5m/30m/2h/12h, sedan `failed` (INT-04, NFR-04).

**Nästa steg**
1. Merga öppna PR:er (F4-02–F6-03).
2. F6-04 Admin: webhooks och leveranslogg.

**Öppet**
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
- Bilagor skapas som `pending`; complete/`ready` saknas i kontraktet.
- Backlog: tilldela annan handläggare i UI (TCK-05).
