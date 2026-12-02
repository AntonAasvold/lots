# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 45)

**Gjort**
- F7-01: `deploy/demo/` med Caddy, Keycloak, MinIO, api/worker/web, `setup.sh`/`reset.sh`, valfri Cloudflare Tunnel och `backup.sh` (pg_dump).

**Nästa steg**
1. Merga öppna PR:er (F4-02–F7-01).
2. F7-02 `deploy/azure/` Bicep.

**Öppet**
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
- Bilagor skapas som `pending`; complete/`ready` saknas i kontraktet.
- Backlog: tilldela annan handläggare i UI (TCK-05).
- Demo-web kräver `./reset.sh --build` så Vite får rätt `VITE_OIDC_ISSUER`.
