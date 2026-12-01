# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 18)

**Gjort**
- F2-04: `POST /agent/v1/tickets` med kund-upsert, `PATCH /tickets/{number}` (status/prio/grupp/tilldelning/taggar), `POST /tickets/{number}/messages` (publikt/internt, MSG-07), Idempotency-Key via `tickets.idempotency_keys`.

**Nästa steg**
1. F2-05: kunder och notiser.

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra.
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
