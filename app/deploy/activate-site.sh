#!/usr/bin/env bash
set -euo pipefail

archive=/tmp/tarkov-site-publish/website.tar.gz
config=/etc/nginx/sites-available/tarkov-squad
site=/var/www/tarkov-squad
backup="/var/backups/tarkov-site-$(date -u +%Y%m%dT%H%M%SZ)"
next=$(mktemp -d /var/www/tarkov-site-next.XXXXXX)
mkdir -p "$backup"
cp "$config" "$backup/nginx.conf"
tar -xzf "$archive" -C "$next"
test -s "$next/index.html"
test -s "$next/download/index.html"
test -s "$next/knight-mark.svg"

old_site=0
new_site=0
rollback() {
  cp "$backup/nginx.conf" "$config"
  if [ "$new_site" -eq 1 ] && [ -d "$site" ]; then mv "$site" "$backup/failed-site"; fi
  if [ "$old_site" -eq 1 ] && [ -d "$backup/previous-site" ]; then mv "$backup/previous-site" "$site"; fi
  nginx -t >/dev/null 2>&1 && systemctl reload nginx || true
}
trap rollback ERR

if [ -d "$site" ]; then mv "$site" "$backup/previous-site"; old_site=1; fi
mv "$next" "$site"
new_site=1
python3 - "$config" <<'PY'
from pathlib import Path
import sys
path = Path(sys.argv[1])
value = path.read_text()
old = '    location / { return 404; }'
new = '    root /var/www/tarkov-squad;\n    location / { try_files $uri $uri/ =404; }'
if old in value:
    path.write_text(value.replace(old, new, 1))
elif new not in value:
    raise SystemExit('Expected site location missing; nginx config left unchanged')
PY
nginx -t
systemctl reload nginx
trap - ERR
echo "Site published; backup: $backup"
