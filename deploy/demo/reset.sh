#!/bin/sh
# Tömmer demon och fyller om med seed (F7-01). Caddy-certifikat behålls.
#
#   ./reset.sh            # images från GHCR
#   ./reset.sh --build    # bygg lokalt (krävs för korrekt VITE_OIDC_ISSUER)
set -eu
cd "$(dirname "$0")"
[ -e .env ] || { echo "Ingen .env: kör ./setup.sh först." >&2; exit 1; }
mkdir -p keycloak/import
rm -rf keycloak/lots-realm.json
if [ ! -f keycloak/import/lots-realm.json ]; then
  url=$(sed -n 's/^DEMO_PUBLIC_URL=//p' .env)
  sed "s|__PUBLIC_URL__|$url|g" keycloak/lots-realm.template.json > keycloak/import/lots-realm.json
fi
if [ "${1:-}" = "--build" ]; then
  docker compose build api worker web migrate
else
  docker compose pull api worker web migrate || true
  echo "Tips: kör ./reset.sh --build första gången så web får rätt OIDC-issuer." >&2
fi
docker compose build caddy
docker compose stop api worker caddy web keycloak seed 2>/dev/null || true
docker compose rm -sf api worker migrate roles postgres minio minio-init keycloak seed 2>/dev/null || true
docker volume rm -f lots-demo_pgdata lots-demo_miniodata lots-demo_keycloak-data 2>/dev/null || true
docker compose --profile seed run --rm seed
docker compose up -d
url=$(sed -n 's/^DEMO_PUBLIC_URL=//p' .env)
[ -n "$url" ] || url="https://$(sed -n 's/^DEMO_DOMAIN=//p' .env)"
echo "Demon är uppe. Gate + Keycloak-inloggning: $url (användare admin/admin efter seed)."
