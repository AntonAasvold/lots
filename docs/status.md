# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-02 (pass 52)

**Gjort**
- TCK-05: byt grupp i ärendesidopanelen (rensar tilldelning; agentlista laddas om).
- `deploy/demo/README.md`: LXC/Proxmox-förutsättningar och checklista.

**Nästa steg**
1. Merga öppna PR:er (#13–#53) underifrån.
2. Sätt upp LXC i Proxmox enligt `deploy/demo/README.md` (`setup.sh` + `reset.sh --build`).

**Öppet**
- Statusövergångsmatrisen är föreslagen – granska gärna.
- Spec-öppen fråga: kategorier/ärendetyper eller räcker taggar + metadata?
- E2E CI: Playwright saknar stöd för ubuntu 26.04.
- Azure Flexible Server i mallen är v16 (Azure-stöd); lokalt/Proxmox kör 18.
