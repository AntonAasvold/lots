# Lots demo (Proxmox)

Compose-stack för en VPS/Proxmox-host: Caddy (HTTPS), Keycloak, MinIO, `api`, `worker`, `web`, Postgres. Motsvarar Petvolds `deploy/demo` (F7-01).

## Första gången

```sh
./setup.sh lots.example.com 'ett långt lösenord'
./reset.sh --build
```

Öppna URL:en, logga in med gate-lösenordet, sedan Keycloak (`admin` / `admin` efter seed).

## Cloudflare Tunnel (valfritt)

Om 80/443 inte ska öppnas: skapa en tunnel i Cloudflare Zero Trust, sätt `CLOUDFLARE_TUNNEL_TOKEN` i `.env` (eller före `setup.sh`) och starta:

```sh
docker compose --profile tunnel up -d
```

## Backup till TrueNAS

Montera NFS/SMB på `BACKUP_DIR` (default `./backups`) och schemalägg:

```sh
15 2 * * * cd /opt/lots/deploy/demo && ./backup.sh >>backups/backup.log 2>&1
```

## DuckDNS / annan port

```sh
DEMO_PORT=8443 DUCKDNS_TOKEN=… ./setup.sh lots.example.duckdns.org 'lösenord'
```
