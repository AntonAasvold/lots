# Lots demo (Proxmox / LXC)

Compose-stack för en VPS eller Proxmox-LXC: Caddy (HTTPS), Keycloak, MinIO, `api`, `worker`, `web`, Postgres. Motsvarar Petvolds `deploy/demo` (F7-01).

## Förutsättningar (LXC)

På Proxmox: skapa en Debian/Ubuntu-container med Docker.

1. **LXC-inställningar** (CT → Options / Features):
   - Nesting: **på** (Docker-i-LXC)
   - keyctl: **på** (behövs för vissa container-runtime)
   - FUSE: valfritt
2. **Resurser** (riktvärde): 4 vCPU, 8 GB RAM, 40+ GB disk.
3. **Nät**: CT får IP (DHCP eller statisk). DNS A/AAAA för domänen pekar hit.
4. **Portar**: 80/443 öppna mot CT (eller Cloudflare Tunnel utan öppna portar).
5. Installera Docker Engine + Compose-plugin i CT.

```sh
# exempel Debian/Ubuntu i CT
apt update && apt install -y ca-certificates curl git
curl -fsSL https://get.docker.com | sh
```

## Första gången

```sh
git clone https://github.com/AntonAasvold/lots.git
cd lots/deploy/demo
./setup.sh lots.example.com 'ett långt lösenord'
./reset.sh --build
```

Öppna URL:en, logga in med gate-lösenordet, sedan Keycloak (`admin` / lösenordet från seed, ofta samma som användarnamn för `agent1`).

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

## DuckDNS / annan port

```sh
DEMO_PORT=8443 DUCKDNS_TOKEN=… ./setup.sh lots.example.duckdns.org 'lösenord'
```

## Uppdatera

```sh
cd ~/lots && git pull
cd deploy/demo && ./reset.sh          # ny testdata
# eller behåll data:
docker compose pull && docker compose up -d
```
