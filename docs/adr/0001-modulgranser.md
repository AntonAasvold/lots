# 0001. Modulgränser

- Status: Föreslagen
- Datum: 2026-12-01

## Sammanhang

Lots är ett ärendehanteringssystem med flera ansvarsområden (agenter, kunder, ärenden, integrationer) men byggs av en liten grupp. Vi behöver tydliga gränser utan mikrotjänsternas driftkostnad.

## Beslut

Modulär monolit: en kodbas och en driftsenhet, uppdelad i `modules/identity`, `modules/customers`, `modules/tickets` och `modules/integrations`. Varje modul har eget databasschema och egen databasroll. Moduler läser aldrig varandras tabeller; de pratar via API eller händelser. Referenser mellan moduler är id:n utan främmande nyckel.

## Konsekvenser

Enkel drift och inga distribuerade transaktioner från start. En modul kan brytas ut senare. Gränserna måste hållas med disciplin, migreringsgranskning och tester (se F0-03).

## Alternativ

Mikrotjänster från start: för mycket drift. En enda databasmodell utan schemagränser: svårt att dela upp senare.

## Källor

- Petvold ADR 0001 (modulär monolit med tydliga modulgränser)
- `docs/SPEC.md` (arkitektur)
