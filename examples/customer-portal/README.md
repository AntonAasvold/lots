# Testportal (F5-03)

Enkel HTML-sida som simulerar en extern kundportal mot Lots kund-API (`/customer/v1`).

## Kör

1. Starta stacken (`docker compose -f compose.dev.yaml up -d`, `npm run migrate`, `npm run seed`, `npm run dev`).
2. Öppna portalen:
   - via API: [http://127.0.0.1:18080/portal](http://127.0.0.1:18080/portal)
   - eller öppna `index.html` direkt (sätt API-bas till `http://127.0.0.1:18080/customer/v1`)
3. Seed-nyckel: `tk_live_seed_lotsdemo-secret-value`
4. Kundreferens: t.ex. `cust-001`

CLI-motsvarighet:

```bash
npm run portal:demo
```

Sidan och skriptet avbryter om svar innehåller `assignee_id`, `group_id` eller `internal: true` (MSG-02, NFR-03).
