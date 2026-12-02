#!/usr/bin/env bash
# Skapar ett ärende via integrations-API:t (POST /api/v1/tickets).
#
# Förutsättning: API-nyckel med scope tickets:write.
#
# 1) Lägg i projektets .env (gitignorerad):
#      LOTS_API_BASE=https://lots.bv7.duckdns.org:8443
#      LOTS_API_KEY=tk_live_…
#
# 2) Kör:
#      ./scripts/create-ticket.sh 'Fel på faktura'
#      ./scripts/create-ticket.sh --demo 'Fel på faktura'
#      ./scripts/create-ticket.sh --local 'Lokalt test'
#      ./scripts/create-ticket.sh --base URL --key KEY 'Ämne' 'Beskrivning'
#
# Utan --demo/--local används LOTS_API_* från miljön/.env, annars lokalt + seed-nyckel.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# Läs bara LOTS_API_* (hela .env kan innehålla ovquotade värden med mellanslag).
if [ -f "$ROOT/.env" ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in
      LOTS_API_BASE=*|LOTS_API_KEY=*)
        key="${line%%=*}"
        val="${line#*=}"
        val="${val%\"}"
        val="${val#\"}"
        val="${val%\'}"
        val="${val#\'}"
        export "$key=$val"
        ;;
    esac
  done < "$ROOT/.env"
fi

usage() {
  sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'
  exit "${1:-0}"
}

BASE="${LOTS_API_BASE:-}"
KEY="${LOTS_API_KEY:-}"
SUBJECT=""
DESCRIPTION=""

while [ $# -gt 0 ]; do
  case "$1" in
    -h|--help) usage 0 ;;
    --demo)
      BASE="${LOTS_API_BASE:-https://lots.bv7.duckdns.org:8443}"
      shift
      ;;
    --local)
      BASE="http://127.0.0.1:18080"
      KEY="tk_live_seed_lotsdemo-secret-value"
      shift
      ;;
    --base)
      BASE="${2:?--base kräver URL}"
      shift 2
      ;;
    --key)
      KEY="${2:?--key kräver API-nyckel}"
      shift 2
      ;;
    --)
      shift
      break
      ;;
    -*)
      echo "Okänd flagga: $1" >&2
      usage 1
      ;;
    *)
      if [ -z "$SUBJECT" ]; then
        SUBJECT="$1"
      elif [ -z "$DESCRIPTION" ]; then
        DESCRIPTION="$1"
      else
        echo "För många argument: $1" >&2
        usage 1
      fi
      shift
      ;;
  esac
done

BASE="${BASE:-http://127.0.0.1:18080}"
KEY="${KEY:-tk_live_seed_lotsdemo-secret-value}"
SUBJECT="${SUBJECT:-Demoärende från create-ticket.sh}"
DESCRIPTION="${DESCRIPTION:-Skapat via scripts/create-ticket.sh}"
EXTERNAL_REF="${EXTERNAL_REF:-ext-$(date +%Y%m%d%H%M%S)-$$}"
CUSTOMER_REF="${CUSTOMER_REF:-demo-customer-001}"
CUSTOMER_NAME="${CUSTOMER_NAME:-Demo Kund AB}"
CUSTOMER_EMAIL="${CUSTOMER_EMAIL:-kund@example.com}"
PRIORITY="${PRIORITY:-normal}"

if [ -z "$KEY" ] || [ "$KEY" = "tk_live_…" ]; then
  echo "Saknar API-nyckel. Sätt LOTS_API_KEY i .env eller använd --key." >&2
  exit 1
fi

json_str() {
  printf '%s' "$1" | node -e 'process.stdout.write(JSON.stringify(require("fs").readFileSync(0,"utf8")))'
}

if command -v uuidgen >/dev/null 2>&1; then
  IDEMPOTENCY_KEY="$(uuidgen | tr '[:upper:]' '[:lower:]')"
else
  IDEMPOTENCY_KEY="idem-$(date +%s)-$$-$RANDOM"
fi

body=$(cat <<EOF
{
  "subject": $(json_str "$SUBJECT"),
  "description": $(json_str "$DESCRIPTION"),
  "priority": $(json_str "$PRIORITY"),
  "external_ref": $(json_str "$EXTERNAL_REF"),
  "customer": {
    "external_ref": $(json_str "$CUSTOMER_REF"),
    "name": $(json_str "$CUSTOMER_NAME"),
    "email": $(json_str "$CUSTOMER_EMAIL")
  }
}
EOF
)

# -k: tolerera ev. lokal/self-signed; följ inte redirects (gate → /login ska synas som fel).
tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
code="$(curl -skS -o "$tmp" -w '%{http_code}' -X POST "${BASE}/api/v1/tickets" \
  -H "Authorization: Bearer ${KEY}" \
  -H 'Content-Type: application/json' \
  -H "Idempotency-Key: ${IDEMPOTENCY_KEY}" \
  -d "${body}")"

echo "POST ${BASE}/api/v1/tickets → HTTP ${code}" >&2
echo "Idempotency-Key: ${IDEMPOTENCY_KEY}" >&2
echo "external_ref: ${EXTERNAL_REF}" >&2

node -e '
const fs = require("fs");
const code = process.argv[1];
const raw = fs.readFileSync(0, "utf8");
let d;
try { d = JSON.parse(raw); } catch {
  console.error("Svar var inte JSON (t.ex. gate-redirect till /login). Body:");
  console.error(raw.slice(0, 500) || "(tom)");
  process.exit(1);
}
if (d.status && d.title && d.number === undefined) {
  console.error(JSON.stringify(d, null, 2));
  process.exit(1);
}
if (!String(code).startsWith("2")) {
  console.error(JSON.stringify(d, null, 2));
  process.exit(1);
}
console.log(JSON.stringify(d, null, 2));
' "$code" < "$tmp"
