#!/bin/sh
# Skapar en Proxmox-LXC för Lots-demon (Docker Compose). Körs på PVE-noden.
#
#   # På Proxmox-hosten:
#   ./create-lxc.sh
#
#   # Från din Mac (kräver ssh root@pve):
#   PROXMOX_HOST=root@pve.example.com ./create-lxc.sh
#
# Miljövariabler (valfria):
#   CTID=210                 Container-ID (default: nästa lediga ≥200)
#   CT_HOSTNAME=lots         Hostname
#   CT_CORES=4
#   CT_MEMORY_MB=8192
#   CT_SWAP_MB=512
#   CT_DISK_GB=40
#   CT_BRIDGE=vmbr0
#   CT_STORAGE=local-lvm     Lagring för rootfs
#   CT_TEMPLATE_STORAGE=local
#   CT_TEMPLATE=             tom = hämta senaste debian-12-standard
#   CT_IP=dhcp               t.ex. dhcp eller 192.168.1.50/24
#   CT_GW=                   gateway om statisk IP
#   CT_PASSWORD=             root-lösenord i CT (slumpas om tom)
#   CT_SSHKEYS=              sökväg till publika nycklar (default: ~/.ssh/authorized_keys om finns)
#   CT_UNPRIVILEGED=1        1=unprivileged (rekommenderat) med nesting+keyctl
#   SKIP_BOOTSTRAP=1         hoppa över Docker/git i CT
#   LOTS_GIT_URL=https://github.com/AntonAasvold/lots.git
#   LOTS_GIT_REF=            branch/tag (tom = default branch)
#   PROXMOX_HOST=            om satt körs hela skriptet via ssh där
set -eu

if [ -n "${PROXMOX_HOST:-}" ] && [ "${LOTS_LXC_REMOTE:-}" != "1" ]; then
  script=$(cd "$(dirname "$0")" && pwd)/create-lxc.sh
  echo "Kör på $PROXMOX_HOST …"
  # shellcheck disable=SC2029
  exec ssh -o BatchMode=yes "$PROXMOX_HOST" \
    "LOTS_LXC_REMOTE=1 CTID='${CTID:-}' CT_HOSTNAME='${CT_HOSTNAME:-lots}' \
     CT_CORES='${CT_CORES:-4}' CT_MEMORY_MB='${CT_MEMORY_MB:-8192}' \
     CT_SWAP_MB='${CT_SWAP_MB:-512}' CT_DISK_GB='${CT_DISK_GB:-40}' \
     CT_BRIDGE='${CT_BRIDGE:-vmbr0}' CT_STORAGE='${CT_STORAGE:-local-lvm}' \
     CT_TEMPLATE_STORAGE='${CT_TEMPLATE_STORAGE:-local}' \
     CT_TEMPLATE='${CT_TEMPLATE:-}' CT_IP='${CT_IP:-dhcp}' CT_GW='${CT_GW:-}' \
     CT_PASSWORD='${CT_PASSWORD:-}' CT_UNPRIVILEGED='${CT_UNPRIVILEGED:-1}' \
     SKIP_BOOTSTRAP='${SKIP_BOOTSTRAP:-}' LOTS_GIT_URL='${LOTS_GIT_URL:-}' \
     LOTS_GIT_REF='${LOTS_GIT_REF:-}' bash -s" < "$script"
fi

command -v pct >/dev/null || {
  echo "pct saknas – kör på en Proxmox-nod, eller sätt PROXMOX_HOST=root@pve" >&2
  exit 1
}

hostname=${CT_HOSTNAME:-lots}
cores=${CT_CORES:-4}
memory=${CT_MEMORY_MB:-8192}
swap=${CT_SWAP_MB:-512}
disk=${CT_DISK_GB:-40}
bridge=${CT_BRIDGE:-vmbr0}
storage=${CT_STORAGE:-local-lvm}
tmpl_storage=${CT_TEMPLATE_STORAGE:-local}
ip=${CT_IP:-dhcp}
gw=${CT_GW:-}
unprivileged=${CT_UNPRIVILEGED:-1}
git_url=${LOTS_GIT_URL:-https://github.com/AntonAasvold/lots.git}
git_ref=${LOTS_GIT_REF:-}

if [ -n "${CTID:-}" ]; then
  ctid=$CTID
else
  ctid=200
  while pct status "$ctid" >/dev/null 2>&1; do
    ctid=$((ctid + 1))
  done
fi

if pct status "$ctid" >/dev/null 2>&1; then
  echo "CT $ctid finns redan." >&2
  exit 1
fi

password=${CT_PASSWORD:-$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-20)}

template=${CT_TEMPLATE:-}
if [ -z "$template" ]; then
  echo "Uppdaterar LXC-mallkatalog …"
  pveam update >/dev/null
  template=$(pveam available -section system | awk '/debian-12-standard.*amd64/ {print $2}' | tail -1)
  [ -n "$template" ] || {
    echo "Hittade ingen debian-12-standard amd64-mall." >&2
    exit 1
  }
  if ! pveam list "$tmpl_storage" | awk '{print $1}' | grep -qx "$tmpl_storage:vztmpl/$template"; then
    echo "Hämtar mall $template till $tmpl_storage …"
    pveam download "$tmpl_storage" "$template"
  fi
  template_vol="$tmpl_storage:vztmpl/$template"
else
  case $template in
    *:*) template_vol=$template ;;
    *) template_vol="$tmpl_storage:vztmpl/$template" ;;
  esac
fi

net="name=eth0,bridge=$bridge"
case $ip in
  dhcp|DHCP) net="$net,ip=dhcp" ;;
  *)
    net="$net,ip=$ip"
    [ -n "$gw" ] && net="$net,gw=$gw"
    ;;
esac

features="nesting=1,keyctl=1"
echo "Skapar CT $ctid ($hostname), $cores cores, ${memory}M RAM, ${disk}G disk …"
# shellcheck disable=SC2086
pct create "$ctid" "$template_vol" \
  --hostname "$hostname" \
  --cores "$cores" \
  --memory "$memory" \
  --swap "$swap" \
  --rootfs "${storage}:${disk}" \
  --net0 "$net" \
  --features "$features" \
  --unprivileged "$unprivileged" \
  --onboot 1 \
  --password "$password" \
  --start 0

if [ -n "${CT_SSHKEYS:-}" ] && [ -f "$CT_SSHKEYS" ]; then
  pct set "$ctid" --ssh-public-keys "$CT_SSHKEYS"
elif [ -f "$HOME/.ssh/authorized_keys" ]; then
  pct set "$ctid" --ssh-public-keys "$HOME/.ssh/authorized_keys"
fi

pct start "$ctid"
# Vänta tills nätet är uppe (dhcp kan ta någon sekund)
i=0
while [ "$i" -lt 30 ]; do
  if pct exec "$ctid" -- true >/dev/null 2>&1; then
    break
  fi
  i=$((i + 1))
  sleep 1
done

if [ "${SKIP_BOOTSTRAP:-}" != "1" ]; then
  echo "Installerar Docker, git och klonar Lots i CT …"
  pct exec "$ctid" -- bash -ec "
    set -euo pipefail
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq
    apt-get install -y -qq ca-certificates curl git
    if ! command -v docker >/dev/null; then
      curl -fsSL https://get.docker.com | sh
    fi
    systemctl enable --now docker
    mkdir -p /opt
    if [ ! -d /opt/lots/.git ]; then
      git clone '$git_url' /opt/lots
    fi
    cd /opt/lots
    if [ -n '$git_ref' ]; then
      git fetch origin
      git checkout '$git_ref'
    fi
    echo
    echo 'Nästa steg inne i CT (eller: pct enter $ctid):'
    echo '  cd /opt/lots/deploy/demo'
    echo \"  ./setup.sh er.domän.se 'gate-lösenord'\"
    echo '  ./reset.sh --build'
  "
fi

ct_ip=$(pct exec "$ctid" -- hostname -I 2>/dev/null | awk '{print $1}' || true)

cat <<EOF

CT $ctid ($hostname) är skapad och startad.
  root-lösenord: $password
  IP:            ${ct_ip:-okänd (kolla dhcp/leases)}
  Gå in:         pct enter $ctid

EOF
