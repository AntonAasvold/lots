# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-02 (pass 54)

**Gjort**
- Mergade hela PR-stacken #1–#56 till `main` (inkl. mobilanpassning #56).

**Nästa steg**
1. Bygg om demo-web på Proxmox (`docker compose build web && docker compose up -d web`) så mobiländringarna når `lots.bv7…`.
2. Ev. städa remote feature-brancher.

**Öppet**
- Statusövergångsmatrisen är föreslagen – granska gärna.
- Spec-öppen fråga: kategorier/ärendetyper eller räcker taggar + metadata?
- E2E CI: Playwright saknar stöd för ubuntu 26.04.
- Azure Flexible Server i mallen är v16 (Azure-stöd); lokalt/Proxmox kör 18.
