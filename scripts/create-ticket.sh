#!/usr/bin/env bash
# Skapar ett ärende via integrations-API:t (POST /api/v1/tickets).
#
# Lokalt (efter npm run seed):
#   ./scripts/create-ticket.sh
#
# Mot demo (kräver API-nyckel med tickets:write):
#   LOTS_API_BASE=https://lots.bv7.duckdns.org:8443 \
#   LOTS_API_KEY='tk_live_…' \
#   ./scripts/create-ticket.sh 'Fel på faktura'
#
# Valfria env:
#   LOTS_API_BASE   default http://127.0.0.1:18080
#   LOTS_API_KEY    default seed-nyckeln
#   EXTERNAL_REF    unik per ärende (default tidsstämpel)
#   CUSTOMER_REF    default demo-customer-001
set -euo pipefail

BASE="${LOTS_API_BASE:-http://127.0.0.1:18080}"
KEY="${LOTS_API_KEY:-tk_live_seed_lotsdemo-secret-value}"
SUBJECT="${1:-Demoärende från create-ticket.sh}"
DESCRIPTION="${2:-Skapat via scripts/create-ticket.sh}"
EXTERNAL_REF="${EXTERNAL_REF:-ext-$(date +%Y%m%d%H%M%S)-$$}"
CUSTOMER_REF="${CUSTOMER_REF:-demo-customer-001}"

if command -v uuidgen >/dev/null 2>&1; then
  IDEMPOTENCY_KEY="$(uuidgen | tr '[:upper:]' '[:lower:]')"
else
  IDEMPOTENCY_KEY="idem-$(date +%s)-$$-$RANDOM"
fi

body=$(cat <<EOF
{
  "subject": $(printf '%s' "$SUBJECT" | node -e 'process.stdout.write(JSON.stringify(require("fs").readFileSync(0,"utf8")))'),
  "description": $(printf '%s' "$DESCRIPTION" | node -e 'process.stdout.write(JSON.stringify(require("fs").readFileSync(0,"utf8")))'),
  "priority": "normal",
  "external_ref": $(printf '%s' "$EXTERNAL_REF" | node -e 'process.stdout.write(JSON.stringify(require("fs").readFileSync(0,"utf8")))'),
  "customer": {
    "external_ref": $(printf '%s' "$CUSTOMER_REF" | node -e 'process.stdout.write(JSON.stringify(require("fs").readFileSync(0,"utf8")))'),
    "name": "Demo Kund AB",
    "email": "kund@example.com"
  }
}
EOF
)

echo "POST ${BASE}/api/v1/tickets" >&2
echo "Idempotency-Key: ${IDEMPOTENCY_KEY}" >&2
echo "external_ref: ${EXTERNAL_REF}" >&2

curl -sS -X POST "${BASE}/api/v1/tickets" \
  -H "Authorization: Bearer ${KEY}" \
  -H 'Content-Type: application/json' \
  -H "Idempotency-Key: ${IDEMPOTENCY_KEY}" \
  -d "${body}" | node -e '
const d = JSON.parse(require("fs").readFileSync(0, "utf8"));
if (d.status && d.title && !d.number) {
  console.error(JSON.stringify(d, null, 2));
  process.exit(1);
}
console.log(JSON.stringify(d, null, 2));
'
