# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 34)

**Gjort**
- F4-04: Integrationsendpoints för tickets/messages/events (AUT-01, INT-05, MSG-02, NFR-02).
- Kund-upsert på `(api_client_id, external_ref)`; samma ticket-`external_ref` → 200.
- Interna meddelanden/händelser filtreras utan scope `tickets:internal`.

**Nästa steg**
1. Merga öppna PR:er (F4-02–F4-04).
2. F4-05 Bilagor (signerade URL:er).

**Öppet**
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
- `withTransaction` via `pool.query`-wrapper håller inte garanterat samma connection (samma mönster som agent-API:t i dag).
- Publika integrationsmeddelanden behandlas som kundsvar (MSG-06/TCK-09), inte agent-first-response.
