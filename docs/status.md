# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-02 (pass 51)

**Gjort**
- Keycloak-login tema `lots` med Web Awesome (`wa-input`/`wa-button`/`wa-checkbox`/`wa-callout`).
- `npm run keycloak:sync-wa` vendorar WA-subset till temat; monteras i lokal/demo-compose.

**Nästa steg**
1. Merga öppna PR:er (#31–#51).
2. Ev. byt grupp i UI; avgör kategorier vs taggar.

**Öppet**
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
- Azure Flexible Server i mallen är v16 (Azure-stöd); lokalt/Proxmox kör 18.
- Demo-web kräver `./reset.sh --build` så Vite får rätt `VITE_OIDC_ISSUER`.
- Full 100k-bench (`npm run perf:seed && npm run perf:bench`) körs manuellt, inte i CI.
- Spec-öppen fråga: kategorier/ärendetyper eller räcker taggar + metadata?
- E2E CI: Playwright saknar stöd för ubuntu 26.04.
