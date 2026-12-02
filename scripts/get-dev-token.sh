#!/usr/bin/env bash
# Hämtar en access token från lokal Keycloak för en testanvändare (F0-02).
# Användning: ./scripts/get-dev-token.sh [username]
set -euo pipefail

USER_NAME="${1:-agent1}"
PASSWORD="${USER_NAME}"
ISSUER="${OIDC_ISSUER:-http://127.0.0.1:8081/realms/lots}"
CLIENT_ID="${OIDC_CLI_CLIENT_ID:-lots-cli}"
CLIENT_SECRET="${OIDC_CLI_CLIENT_SECRET:-lots-cli-secret}"

response="$(curl -sS -X POST "${ISSUER}/protocol/openid-connect/token" \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d "grant_type=password" \
  -d "client_id=${CLIENT_ID}" \
  -d "client_secret=${CLIENT_SECRET}" \
  -d "username=${USER_NAME}" \
  -d "password=${PASSWORD}" \
  -d "scope=openid profile email")"

access_token="$(printf '%s' "${response}" | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); if(!d.access_token){console.error(JSON.stringify(d,null,2)); process.exit(1)}; process.stdout.write(d.access_token)')"

printf '%s\n' "${access_token}"
