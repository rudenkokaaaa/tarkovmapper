#!/usr/bin/env bash
set -Eeuo pipefail
[[ $EUID -eq 0 ]] || { echo 'Run with sudo' >&2; exit 1; }
systemctl disable --now tarkov-squad
rm -f -- /etc/systemd/system/tarkov-squad.service /etc/nginx/sites-enabled/tarkov-squad
systemctl daemon-reload
nginx -t && systemctl reload nginx
echo 'Service removed. Accounts, database, backups, certificates and binaries preserved.'
