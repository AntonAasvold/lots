# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 47)

**Gjort**
- F7-03: GitHub Actions `azure-deploy.yml` med OIDC-login, migrate-jobb sedan revision av api/worker/web.

**Nästa steg**
1. Merga öppna PR:er (F4-02–F7-03).
2. F7-04 Prestanda (NFR-07) och WCAG (NFR-08).

**Öppet**
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
- Bilagor skapas som `pending`; complete/`ready` saknas i kontraktet.
- Backlog: tilldela annan handläggare i UI (TCK-05).
- Azure Flexible Server i mallen är v16 (Azure-stöd); lokalt/Proxmox kör 18.
- Demo-web kräver `./reset.sh --build` så Vite får rätt `VITE_OIDC_ISSUER`.
- Azure-deploy kräver Entra federerad credential + GitHub secrets/vars (se `deploy/azure/README.md`).
