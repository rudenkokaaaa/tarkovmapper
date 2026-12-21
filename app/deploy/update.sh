#!/usr/bin/env bash
set -Eeuo pipefail
[[ $EUID -eq 0 ]] || { echo 'Run with sudo' >&2; exit 1; }
bundle=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
[[ -f "$bundle/source/go.mod" ]] || { echo 'Missing source directory' >&2; exit 1; }
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
(cd "$bundle/source" && CGO_ENABLED=1 go test ./... && CGO_ENABLED=1 go build -trimpath -o "$stage/party-server" ./cmd/server)
systemctl stop tarkov-squad
if ! backup=$(bash "$bundle/backup.sh"); then systemctl start tarkov-squad; exit 1; fi
rollback() {
 systemctl stop tarkov-squad || true
 tar -xzf "$backup" -C "$stage" ./party-server ./party.db
 install -m 0755 "$stage/party-server" /opt/tarkov-squad/party-server
 install -o tarkov-squad -g tarkov-squad -m 0600 "$stage/party.db" /var/lib/tarkov-squad/party.db
 systemctl start tarkov-squad
 echo "Update rolled back; backup: $backup" >&2
 exit 1
}
trap rollback ERR
install -m 0755 "$stage/party-server" /opt/tarkov-squad/party-server.new
mv /opt/tarkov-squad/party-server.new /opt/tarkov-squad/party-server
systemctl start tarkov-squad
for attempt in {1..20}; do
 if curl --fail --silent http://127.0.0.1:8765/health >/dev/null; then trap - ERR; echo "Updated; backup: $backup"; exit 0; fi
 sleep 1
done
rollback
