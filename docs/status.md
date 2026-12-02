# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 49)

**Gjort**
- Backlog TCK-05: `GET /agent/v1/agents?group_id=` + tilldelningsväljare i ärendesidopanelen (`a` = tilldela mig kvar).

**Nästa steg**
1. Merga öppna PR:er (F4-02–F7-04 + denna).
2. Övrigt öppet: bilaga complete/`ready`, byt grupp i UI, kategorier vs taggar.

**Öppet**
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
- Bilagor skapas som `pending`; complete/`ready` saknas i kontraktet.
- Azure Flexible Server i mallen är v16 (Azure-stöd); lokalt/Proxmox kör 18.
- Demo-web kräver `./reset.sh --build` så Vite får rätt `VITE_OIDC_ISSUER`.
- Full 100k-bench (`npm run perf:seed && npm run perf:bench`) körs manuellt, inte i CI.
- Spec-öppen fråga: kategorier/ärendetyper eller räcker taggar + metadata?
