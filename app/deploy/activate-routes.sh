#!/usr/bin/env bash
set -Eeuo pipefail
stage=${1:?}
[[ $stage == /root/tarkov-route-* && -x "$stage/party-server" ]]
db=/var/lib/tarkov-squad/party.db
target=/opt/tarkov-squad/party-server
install -d -m 0700 /var/backups/tarkov-squad
stamp=$(date -u +%Y%m%dT%H%M%SZ)-$$
old=/var/backups/tarkov-squad/party-server-before-routes-$stamp
backup=/var/backups/tarkov-squad/party-before-routes-$stamp.db
systemctl stop tarkov-squad
trap 'systemctl start tarkov-squad || true' EXIT
cp -p "$target" "$old"
sqlite3 "$db" ".backup '$backup'"
chmod 0600 "$backup"
test "$(sqlite3 "$backup" 'pragma integrity_check')" = ok
sha256sum "$backup" "$old" > "$backup.sha256"
rollback() {
 trap - ERR
 systemctl stop tarkov-squad || true
 install -m 0755 "$old" "$target"
 systemctl start tarkov-squad || true
 echo "FAILED: previous server restored; database backup: $backup" >&2
 exit 1
}
trap rollback ERR
install -m 0755 "$stage/party-server" "$target.new"
mv "$target.new" "$target"
systemctl start tarkov-squad
for attempt in {1..20}; do if curl -fsS http://127.0.0.1:8765/health > "$stage/health.json"; then break; fi; sleep 1; done
python3 - "$stage/health.json" <<'PY'
import json,sys
with open(sys.argv[1]) as f: status=json.load(f)
assert status['status']=='healthy' and status['protocolVersion']=='2'
PY
test "$(curl -sS -o /dev/null -w '%{http_code}' https://tarkov.koddona.ru/api/auth/me)" = 401
test "$(sqlite3 "$db" 'pragma integrity_check')" = ok
trap - ERR EXIT
echo "UPDATED. Database backup: $backup; previous binary: $old"
