#!/bin/bash
# Installs or updates the SeekFit server on Ubuntu. Safe to run again: accounts and backups are kept.
# Usage, from a copy of this folder: sudo ./setup.sh your.domain
set -euo pipefail
DOMAIN="${1:?Give the domain name, for example seekfit.example.org}"
VERSION=0.40.6
cd "$(dirname "$0")"

# This server has little memory. Swap keeps it alive during short peaks.
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap -q /swapfile && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

id seekfit &>/dev/null || useradd --system --home-dir /var/lib/seekfit --shell /usr/sbin/nologin seekfit
install -d -o seekfit -g seekfit -m 700 /var/lib/seekfit
install -d /opt/seekfit

if [ "$(/opt/seekfit/pocketbase --version 2>/dev/null | awk '{print $NF}')" != "$VERSION" ]; then
  ARCH=$(dpkg --print-architecture)
  TMP=$(mktemp -d)
  FILE="pocketbase_${VERSION}_linux_${ARCH}.zip"
  for f in "$FILE" checksums.txt; do curl -fsSL -o "$TMP/$f" "https://github.com/pocketbase/pocketbase/releases/download/v$VERSION/$f"; done
  (cd "$TMP" && grep " $FILE\$" checksums.txt | sha256sum -c -)
  python3 -c 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extract("pocketbase", sys.argv[2])' "$TMP/$FILE" "$TMP"
  install -m 755 "$TMP/pocketbase" /opt/seekfit/pocketbase
  rm -r "$TMP"
fi
rm -rf /opt/seekfit/pb_hooks /opt/seekfit/pb_migrations
cp -r pb_hooks pb_migrations /opt/seekfit/
chown -R root:root /opt/seekfit && chmod -R a+rX /opt/seekfit

cat > /usr/local/bin/seekfit <<'EOF'
#!/bin/sh
# Runs a server command with the right folders, for example: sudo seekfit invite
run() { runuser -u seekfit -- /opt/seekfit/pocketbase "$@" --dir=/var/lib/seekfit --hooksDir=/opt/seekfit/pb_hooks --migrationsDir=/opt/seekfit/pb_migrations; }
if [ "$1" = password ]; then
  run password "$2" || exit 1
  trap 'stty echo' EXIT
  stty -echo
  printf 'New password: '; IFS= read -r A; echo
  printf 'The same again: '; IFS= read -r B; echo
  if [ "$A" != "$B" ]; then echo 'These were not the same. Nothing was changed.'; exit 1; fi
  if [ -z "$A" ]; then echo 'Nothing was changed.'; exit 1; fi
  SEEKFIT_PASSWORD="$A"; export SEEKFIT_PASSWORD
fi
run "$@"
EOF
chmod 755 /usr/local/bin/seekfit

cat > /etc/systemd/system/seekfit.service <<EOF
[Unit]
Description=SeekFit accounts and backup
After=network-online.target
Wants=network-online.target

[Service]
User=seekfit
ExecStart=/opt/seekfit/pocketbase serve $DOMAIN --dir=/var/lib/seekfit --hooksDir=/opt/seekfit/pb_hooks --migrationsDir=/opt/seekfit/pb_migrations --hooksWatch=false
Restart=always
RestartSec=5
LimitNOFILE=4096
MemoryMax=600M
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/var/lib/seekfit

[Install]
WantedBy=multi-user.target
EOF

# Oracle's Ubuntu has a firewall of its own, apart from the rules in the Oracle console.
for PORT in 80 443; do
  iptables -C INPUT -p tcp -m state --state NEW -m tcp --dport $PORT -j ACCEPT 2>/dev/null ||
    iptables -I INPUT "$(iptables -L INPUT --line-numbers | awk '/REJECT/ {print $1; exit}')" -p tcp -m state --state NEW -m tcp --dport $PORT -j ACCEPT
done
if command -v netfilter-persistent >/dev/null; then netfilter-persistent save >/dev/null 2>&1; fi

systemctl daemon-reload
systemctl enable -q seekfit
systemctl restart seekfit
sleep 2
systemctl is-active seekfit
