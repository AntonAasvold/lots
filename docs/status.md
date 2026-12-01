# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 14)

**Gjort**
- F1-08: `npm run seed` – 1 admin, 3 agenter, 2 grupper, 1 API-klient, 20 kunder, 100 ärenden × 3 meddelanden (påhittat).
- Fas 1 avbockad i PR:er 7–14 (stackade).

**Nästa steg**
1. Granska/merga öppna PR:er (F0 + F1) i nummerordning.
2. Sätt ADR 0001–0004 till Beslutad.
3. Uppdrag F2-01: kontrakt agent-API.

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra.
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Statusövergångsmatrisen i `modules/tickets/src/status.ts` är föreslagen – granska gärna.
- Seedade agenter har subject `seed-admin` / `seed-agent1`…; koppling till Keycloak-subject i F2-02.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
