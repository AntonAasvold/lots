#!/bin/sh
# Writes deploy/demo/.env and Keycloak realm import for the demo domain (F7-01).
#
#   ./setup.sh lots.example.com 'a long password'
#
# HTTP on port 80 (ingen TLS):
#   DEMO_PORT=80 ./setup.sh lots.name.duckdns.org 'a long password'
#
# Alternate HTTPS port + DuckDNS DNS-01:
#   DEMO_PORT=8443 DUCKDNS_TOKEN=... ./setup.sh lots.name.duckdns.org 'a long password'
#
# Optional Cloudflare Tunnel token:
#   CLOUDFLARE_TUNNEL_TOKEN=... ./setup.sh ...
set -eu
cd "$(dirname "$0")"
domain=${1:?ge domän för demon, t.ex. lots.example.com}
password=${2:?ge gemensamt gate-lösenord}
port=${DEMO_PORT:-443}
token=${DUCKDNS_TOKEN:-}
if [ -e .env ]; then
  echo ".env finns redan. Ta bort den för att skapa nya hemligheter (data blir oläsbar)." >&2
  echo "För att bara byta publik URL/port: redigera DEMO_* i .env och kör ./repoint-url.sh" >&2
  exit 1
fi
case $port in
  ''|*[!0-9]*) echo "DEMO_PORT måste vara ett portnummer, fick: $port" >&2; exit 1 ;;
esac

if [ "$port" = 80 ]; then
  url="http://$domain"
  site="http://$domain"
  tls=off
  ssl_required=none
elif [ -n "$token" ]; then
  [ ${#token} -eq 36 ] || { echo "DUCKDNS_TOKEN måste vara 36 tecken från duckdns.org." >&2; exit 1; }
  case $domain in
    *.duckdns.org) ;;
    *) echo "DUCKDNS_TOKEN gäller bara *.duckdns.org, fick: $domain" >&2; exit 1 ;;
  esac
  tls=duckdns
  ssl_required=external
  if [ "$port" = 443 ]; then
    url="https://$domain"
    site="$domain"
  else
    url="https://$domain:$port"
    site="$domain"
  fi
elif [ "$port" = 443 ]; then
  url="https://$domain"
  site="$domain"
  tls=http
  ssl_required=external
else
  echo "På port $port (HTTPS) kan Let's Encrypt inte validera över http. Ange DUCKDNS_TOKEN också, eller använd DEMO_PORT=80 för HTTP." >&2
  exit 1
fi

hex() { openssl rand -hex 24; }
hash=$(docker run --rm caddy:2.11.7-alpine caddy hash-password --plaintext "$password")
umask 077
mkdir -p keycloak/import
# Remove mistaken directory left by Docker if a file mount was missing earlier.
rm -rf keycloak/lots-realm.json
sed -e "s|__PUBLIC_URL__|$url|g" -e "s|\"sslRequired\": \"external\"|\"sslRequired\": \"$ssl_required\"|g" \
  keycloak/lots-realm.template.json > keycloak/import/lots-realm.json

cat > .env <<ENV
DEMO_DOMAIN=$domain
DEMO_PUBLIC_URL=$url
DEMO_SITE_ADDRESS=$site
DEMO_TLS=$tls
DUCKDNS_TOKEN=$token
DEMO_USER=demo
DEMO_PASSWORD_HASH='$hash'
DEMO_GATE=$(hex)
LOTS_TAG=main
POSTGRES_PASSWORD=$(hex)
S3_SECRET_KEY=$(hex)
KEYCLOAK_ADMIN=admin
KEYCLOAK_ADMIN_PASSWORD=$(hex)
CLOUDFLARE_TUNNEL_TOKEN=${CLOUDFLARE_TUNNEL_TOKEN:-}
BACKUP_DIR=./backups
ENV
echo "Skrev $(pwd)/.env för $url. Nästa steg: ./reset.sh"
