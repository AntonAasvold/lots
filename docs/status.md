# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 15)

**Gjort**
- F2-01: `contracts/common.yaml` + `contracts/agent.yaml` (alla agent-endpoints), riktig `contracts:lint` med swagger-parser och Lots-konventioner (`data`/`next_cursor`, Idempotency-Key på POST).

**Nästa steg**
1. F2-02: OIDC-middleware och `GET /me`.

**Öppet**
- Specen: inloggning e-post/lösenord vs OIDC. Förslag: `/login` → Keycloak/Entra.
- Specen: externa anrop med uuid vs `tkt_`-id. Förslag: `tkt_`-id eller `number`.
- Statusövergångsmatrisen i `modules/tickets/src/status.ts` är föreslagen – granska gärna.
- Seedade agenter har subject `seed-admin` / `seed-agent1`…; koppling till Keycloak-subject i F2-02.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
