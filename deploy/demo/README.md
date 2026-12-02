# Lots demo (Proxmox / LXC)

Compose-stack för en VPS eller Proxmox-LXC: Caddy (HTTPS), Keycloak, MinIO, `api`, `worker`, `web`, Postgres. Motsvarar Petvolds `deploy/demo` (F7-01).

## Förutsättningar (LXC)

På Proxmox: en Debian-container med Docker (Nesting + keyctl).

### Skapa CT från terminalen

Skriptet `create-lxc.sh` körs **på Proxmox-noden** (eller via SSH):

```sh
# Från din Mac (ssh-nyckel till root@pve):
PROXMOX_HOST=root@pve.example.com ./deploy/demo/create-lxc.sh

# Eller direkt på PVE (kopiera skriptet eller klona repot där):
./create-lxc.sh
```

Vanliga anpassningar:

```sh
CTID=210 CT_HOSTNAME=lots CT_IP=192.168.1.50/24 CT_GW=192.168.1.1 \
  LOTS_GIT_REF=feat-lots-logo \
  PROXMOX_HOST=root@pve ./deploy/demo/create-lxc.sh
```

Skriptet sätter nesting/keyctl, startar CT, installerar Docker och klonar Lots till `/opt/lots`.

Manuellt i UI istället: Features Nesting + keyctl, ~4 vCPU / 8 GB / 40 GB, DNS → CT:ns IP, öppna 80/443 (eller Cloudflare Tunnel).

## Första gången (Lots i CT)

```sh
pct enter <CTID>
cd /opt/lots/deploy/demo
./setup.sh lots.example.com 'ett långt lösenord'
./reset.sh --build
```

Öppna URL:en, logga in med gate-lösenordet, sedan Keycloak (`admin` / lösenordet från seed, ofta samma som användarnamn för `agent1`).

Integrations- och kund-API (`/api/v1`, `/customer/v1`) samt `/docs` går **förbi** gate-lösenordet — de skyddas av API-nyckel. Handläggarappen (`/` + `/agent`) kräver fortfarande gate.

> Images på GHCR kan vara privata. Använd `./reset.sh --build` första gången, eller `docker login ghcr.io` och `LOTS_TAG=main` utan `--build`.

## Checklist före go-live

- [ ] Domän pekar på CT:ns IP
- [ ] `./setup.sh` + `./reset.sh --build` grönt
- [ ] Gate-lösenord fungerar; Keycloak-login visar Lots-tema
- [ ] `npm run seed` / seed-jobbet i compose har skapat agenter
- [ ] Backup-katalog monterad (TrueNAS) om nattlig dump ska köras
- [ ] (Valfritt) Cloudflare Tunnel i stället för öppna 80/443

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

## HTTP på port 80

När 80 är öppen men du inte vill (eller kan) köra HTTPS:

```sh
DEMO_PORT=80 ./setup.sh lots.example.duckdns.org 'lösenord'
./reset.sh --build
```

Befintlig demo (behåll data) — byt publik URL:

```sh
cd /opt/lots && git pull
cd deploy/demo
DEMO_PORT=80 ./repoint-url.sh
```

Öppna sedan `http://lots.example.duckdns.org` (gate-lösenordet oförändrat).

## DuckDNS / annan HTTPS-port

```sh
DEMO_PORT=8443 DUCKDNS_TOKEN=… ./setup.sh lots.example.duckdns.org 'lösenord'
```

Caddy lyssnar fortfarande på 80/443 i containern; `DEMO_PORT` styr den **publika** URL:en (OIDC/Keycloak/web). DNAT/brandvägg måste peka rätt ytterport → 443 (HTTPS) eller 80 (HTTP).

## Uppdatera

```sh
cd ~/lots && git pull
cd deploy/demo && ./reset.sh          # ny testdata
# eller behåll data:
docker compose pull && docker compose up -d
```
