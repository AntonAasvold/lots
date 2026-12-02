# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 48)

**Gjort**
- F7-04: Prestanda-script (`perf:seed`/`perf:bench`), index-test (NFR-07), WCAG-genomgång + skip-länk/fokus/reduced-motion (NFR-08).

**Nästa steg**
1. Merga öppna PR:er (F4-02–F7-04).
2. Roadmap klar enligt uppdrag – plocka backlog (t.ex. tilldela annan handläggare) eller driftsätt demo/Azure.

**Öppet**
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
- Bilagor skapas som `pending`; complete/`ready` saknas i kontraktet.
- Backlog: tilldela annan handläggare i UI (TCK-05).
- Azure Flexible Server i mallen är v16 (Azure-stöd); lokalt/Proxmox kör 18.
- Demo-web kräver `./reset.sh --build` så Vite får rätt `VITE_OIDC_ISSUER`.
- Full 100k-bench (`npm run perf:seed && npm run perf:bench`) körs manuellt, inte i CI.
