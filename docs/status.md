# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-02 (pass 53)

**Gjort**
- UI: mobilanpassning av handläggarappen (drawer-nav, topbar, kö, ärendevy/composer).

**Nästa steg**
1. Merga öppna PR:er underifrån (inkl. mobil-PR när den är uppe).
2. Bygg om demo-web (`./reset.sh --build` eller `docker compose build web`) och verifiera på telefon.

**Öppet**
- Statusövergångsmatrisen är föreslagen – granska gärna.
- Spec-öppen fråga: kategorier/ärendetyper eller räcker taggar + metadata?
- E2E CI: Playwright saknar stöd för ubuntu 26.04.
- Azure Flexible Server i mallen är v16 (Azure-stöd); lokalt/Proxmox kör 18.
- Keycloak `KC_HOSTNAME` vs `/auth` (issuer i discovery) – bevaka efter demofix.
