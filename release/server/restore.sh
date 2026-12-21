#!/usr/bin/env bash
set -Eeuo pipefail
[[ $EUID -eq 0 && $# -eq 1 ]] || { echo 'Usage: sudo bash restore.sh /var/backups/tarkov-squad/backup-N.tar.gz' >&2; exit 1; }
archive=$(realpath -- "$1")
[[ -f "$archive" && -f "$archive.sha256" ]] || { echo 'Archive or checksum missing' >&2; exit 1; }
sha256sum --check "$archive.sha256"
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
# Extract only known filenames, never arbitrary archive paths or configuration.
tar -xzf "$archive" -C "$stage" ./party.db ./party-server
[[ $(sqlite3 "$stage/party.db" 'PRAGMA integrity_check;') == ok ]]
bundle=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
systemctl stop tarkov-squad
if ! bash "$bundle/backup.sh"; then systemctl start tarkov-squad; exit 1; fi
install -o tarkov-squad -g tarkov-squad -m 0600 "$stage/party.db" /var/lib/tarkov-squad/party.db
install -m 0755 "$stage/party-server" /opt/tarkov-squad/party-server
systemctl start tarkov-squad
curl --retry 10 --retry-connrefused --retry-delay 1 --fail http://127.0.0.1:8765/health
