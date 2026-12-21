#!/usr/bin/env bash
set -Eeuo pipefail
[[ $EUID -eq 0 ]] || { echo 'Run with sudo' >&2; exit 1; }
umask 077
root=/var/backups/tarkov-squad
install -d -m 0700 "$root"
stage=$(mktemp -d "$root/.backup.XXXXXX")
trap 'rm -rf -- "$stage"' EXIT
[[ -f /var/lib/tarkov-squad/party.db ]] || { echo 'Database not found' >&2; exit 1; }
sqlite3 /var/lib/tarkov-squad/party.db ".backup '$stage/party.db'"
[[ $(sqlite3 "$stage/party.db" 'PRAGMA integrity_check;') == ok ]]
cp -p /opt/tarkov-squad/party-server "$stage/party-server"
cp -p /etc/systemd/system/tarkov-squad.service "$stage/tarkov-squad.service"
if [[ -f /etc/nginx/sites-available/tarkov-squad ]]; then cp -p /etc/nginx/sites-available/tarkov-squad "$stage/nginx.conf"; fi
archive="$root/backup-$(date -u +%Y%m%dT%H%M%SZ)-$$.tar.gz"
tar -czf "$archive" -C "$stage" .
sha256sum "$archive" > "$archive.sha256"
printf '%s\n' "$archive"
