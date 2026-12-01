#!/bin/sh
# Nattlig pg_dump till TrueNAS/NFS (F7-01). Montera lagringen på BACKUP_DIR.
#
#   ./backup.sh
# Cron-exempel (02:15): 15 2 * * * cd /opt/lots/deploy/demo && ./backup.sh >>backups/backup.log 2>&1
set -eu
cd "$(dirname "$0")"
[ -e .env ] || { echo "Ingen .env: kör ./setup.sh först." >&2; exit 1; }
# shellcheck disable=SC1091
set -a
. ./.env
set +a
dir=${BACKUP_DIR:-./backups}
mkdir -p "$dir"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
file="$dir/lots-$stamp.sql.gz"
docker compose exec -T postgres \
  pg_dump -U lots -d lots --no-owner --no-acl \
  | gzip -c > "$file"
# Behåll de senaste 14 dumpfilerna.
ls -1t "$dir"/lots-*.sql.gz 2>/dev/null | tail -n +15 | xargs -r rm -f
echo "Skrev $file"
