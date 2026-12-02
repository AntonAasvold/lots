# Prestanda (NFR-07)

Mål: kölistor och sök svarar under 300 ms (p95) vid 100 000 ärenden. Index finns i `db/migrations/0004_tickets.sql`.

## Kör

```sh
# Valfritt: fyll databasen (tar tid/disk)
PERF_TICKET_COUNT=100000 npm run perf:seed

# Mät list + sök via listTicketsForAgent
npm run perf:bench
```

`perf:bench` failar om p95 ≥ `PERF_P95_MS` (default 300).

## CI

`db/test/perf-indexes.test.ts` körs i `npm run test:db` och kräver att EXPLAIN använder index för status-, sök- och assignee-filter. Full 100k-bench körs manuellt (inte i CI).
