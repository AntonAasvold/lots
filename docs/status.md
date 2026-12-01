# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 46)

**Gjort**
- F7-02: `deploy/azure/` Bicep för CAE, api/worker/web, migrate-jobb, Postgres Flexible Server, Blob, Key Vault och managed identity.

**Nästa steg**
1. Merga öppna PR:er (F4-02–F7-02).
2. F7-03 GitHub Actions med OIDC-federation mot Azure.

**Öppet**
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
- Bilagor skapas som `pending`; complete/`ready` saknas i kontraktet.
- Backlog: tilldela annan handläggare i UI (TCK-05).
- Azure Flexible Server i mallen är v16 (Azure-stöd); lokalt/Proxmox kör 18.
- Demo-web kräver `./reset.sh --build` så Vite får rätt `VITE_OIDC_ISSUER`.
