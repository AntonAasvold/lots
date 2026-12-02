#!/bin/sh
# Uppdaterar publik URL / TLS-läge i befintlig .env utan att nollställa databasen.
#
#   DEMO_PORT=80 ./repoint-url.sh
#   DEMO_PORT=443 DUCKDNS_TOKEN=… ./repoint-url.sh
#   DEMO_PORT=443 ./repoint-url.sh          # HTTP-01 Let's Encrypt
set -eu
cd "$(dirname "$0")"
[ -e .env ] || { echo "Ingen .env: kör ./setup.sh först." >&2; exit 1; }

domain=$(sed -n 's/^DEMO_DOMAIN=//p' .env)
[ -n "$domain" ] || { echo "DEMO_DOMAIN saknas i .env" >&2; exit 1; }
port=${DEMO_PORT:-80}
token=${DUCKDNS_TOKEN:-$(sed -n 's/^DUCKDNS_TOKEN=//p' .env)}

case $port in
  ''|*[!0-9]*) echo "DEMO_PORT måste vara ett portnummer, fick: $port" >&2; exit 1 ;;
esac

if [ "$port" = 80 ]; then
  url="http://$domain"
  site="http://$domain"
  tls=off
  ssl_required=none
elif [ -n "$token" ]; then
  tls=duckdns
  ssl_required=external
  if [ "$port" = 443 ]; then url="https://$domain"; site="$domain"
  else url="https://$domain:$port"; site="$domain"; fi
elif [ "$port" = 443 ]; then
  url="https://$domain"
  site="$domain"
  tls=http
  ssl_required=external
else
  echo "Port $port kräver DUCKDNS_TOKEN, eller använd DEMO_PORT=80." >&2
  exit 1
fi

tmp=$(mktemp)
awk -v url="$url" -v site="$site" -v tls="$tls" -v token="$token" '
  BEGIN { u=0; s=0; t=0; d=0 }
  /^DEMO_PUBLIC_URL=/ { print "DEMO_PUBLIC_URL=" url; u=1; next }
  /^DEMO_SITE_ADDRESS=/ { print "DEMO_SITE_ADDRESS=" site; s=1; next }
  /^DEMO_TLS=/ { print "DEMO_TLS=" tls; t=1; next }
  /^DEMO_COOKIE_FLAGS=/ { next }
  /^DEMO_COOKIE_SECURE=/ { next }
  /^DUCKDNS_TOKEN=/ { print "DUCKDNS_TOKEN=" token; d=1; next }
  { print }
  END {
    if (!u) print "DEMO_PUBLIC_URL=" url
    if (!s) print "DEMO_SITE_ADDRESS=" site
    if (!t) print "DEMO_TLS=" tls
    if (!d) print "DUCKDNS_TOKEN=" token
  }
' .env > "$tmp"
mv "$tmp" .env

mkdir -p keycloak/import
rm -rf keycloak/lots-realm.json
sed -e "s|__PUBLIC_URL__|$url|g" -e "s|\"sslRequired\": \"external\"|\"sslRequired\": \"$ssl_required\"|g" \
  keycloak/lots-realm.template.json > keycloak/import/lots-realm.json

echo "Uppdaterade .env → $url (TLS=$tls). Bygger om web och startar om front/Keycloak…"
docker compose build web
# Keycloak importerar bara realm vid tom data-volym; hostname styrs av KC_HOSTNAME via .env.
docker compose up -d --force-recreate caddy keycloak api web
echo "Klart. Öppna $url (gate-lösenordet oförändrat)."
echo "Om Keycloak fortfarande pekar fel i discovery: docker compose restart keycloak && vänta healthy."
