#!/usr/bin/env bash
set -Eeuo pipefail

if [[ ${EUID} -ne 0 ]]; then
  echo 'Запустите: sudo bash install.sh' >&2
  exit 1
fi
if ! command -v apt-get >/dev/null || ! command -v systemctl >/dev/null; then
  echo 'Требуется Ubuntu с apt и systemd.' >&2
  exit 1
fi

bundle_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source_dir="$bundle_dir/source"
[[ -f "$source_dir/go.mod" && -f "$source_dir/cmd/server/main.go" ]] || {
  echo 'Не найден каталог source рядом с install.sh.' >&2; exit 1;
}
echo 'Установка HTTPS для tarkov.koddona.ru; серверная аутентификация ещё не готова.'

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y --no-install-recommends golang-go gcc libc6-dev ca-certificates sqlite3 curl nginx certbot
build_dir=$(mktemp -d)
trap 'rm -rf -- "$build_dir"' EXIT
go_cmd=$(command -v go)
go_version=$("$go_cmd" env GOVERSION)
if ! printf '%s\n%s\n' go1.25.0 "$go_version" | sort -VC; then
  if [[ $(uname -m) != x86_64 ]]; then
    echo "Для этой архитектуры нужен Go 1.25.0 или новее, найден $go_version." >&2; exit 1
  fi
  echo "Системный Go ($go_version) старый; загружаем официальный Go 1.25.0."
  curl --fail --location --retry 2 -o "$build_dir/go.tar.gz" https://go.dev/dl/go1.25.0.linux-amd64.tar.gz
  echo "2852af0cb20a13139b3448992e69b868e50ed0f8a1e5940ee1de9e19a123b613  $build_dir/go.tar.gz" | sha256sum --check --status || { echo 'Ошибка контрольной суммы Go.' >&2; exit 1; }
  tar -xzf "$build_dir/go.tar.gz" -C "$build_dir"
  go_cmd="$build_dir/go/bin/go"
fi

echo 'Сборка сервера с SQLite…'
(cd "$source_dir" && CGO_ENABLED=1 "$go_cmd" build -trimpath -o "$build_dir/party-server" ./cmd/server)

if ! getent group tarkov-squad >/dev/null; then
  groupadd --system tarkov-squad
fi
if ! id tarkov-squad >/dev/null 2>&1; then
  useradd --system --gid tarkov-squad --home-dir /var/lib/tarkov-squad --shell /usr/sbin/nologin tarkov-squad
fi
install -d -m 0755 /opt/tarkov-squad
install -d -o tarkov-squad -g tarkov-squad -m 0750 /var/lib/tarkov-squad
install -d -m 0700 /var/backups/tarkov-squad

if [[ -f /var/lib/tarkov-squad/party.db ]]; then
  backup="/var/backups/tarkov-squad/party-$(date -u +%Y%m%dT%H%M%SZ)-$$.db"
  sqlite3 /var/lib/tarkov-squad/party.db ".backup '$backup'"
  chmod 0600 "$backup"
  echo "Резервная копия базы: $backup"
fi
if [[ -f /opt/tarkov-squad/party-server ]]; then
  cp -p /opt/tarkov-squad/party-server "/var/backups/tarkov-squad/party-server-$(date -u +%Y%m%dT%H%M%SZ)-$$"
fi

install -m 0755 "$build_dir/party-server" /opt/tarkov-squad/party-server.new
mv -f /opt/tarkov-squad/party-server.new /opt/tarkov-squad/party-server
if [[ -f "$source_dir/REVISION" ]]; then
  revision=$(<"$source_dir/REVISION")
  if [[ "$revision" =~ ^[0-9a-f]{40}$ ]]; then
    printf '%s\n' "$revision" > /opt/tarkov-squad/source-revision
  else
    echo 'Некорректный source/REVISION; установленная версия не будет привязана к коммиту.' >&2
    rm -f -- /opt/tarkov-squad/source-revision
  fi
else
  rm -f -- /opt/tarkov-squad/source-revision
fi
install -m 0644 "$bundle_dir/tarkov-squad.service" /etc/systemd/system/tarkov-squad.service
systemctl daemon-reload
systemctl enable --now tarkov-squad.service
systemctl restart tarkov-squad.service

for attempt in {1..15}; do
  if curl --silent --fail --max-time 2 http://127.0.0.1:8765/health >/dev/null; then
    break
  fi
  sleep 1
done
if ! curl --silent --fail --max-time 2 http://127.0.0.1:8765/health >/dev/null; then
  echo 'Сервер не ответил на /health. Проверьте: journalctl -u tarkov-squad -n 100' >&2
  exit 1
fi

site=/etc/nginx/sites-available/tarkov-squad
enabled=/etc/nginx/sites-enabled/tarkov-squad
if [[ -e "$enabled" && ! -L "$enabled" ]] || { [[ -L "$enabled" ]] && [[ $(readlink "$enabled") != "$site" ]]; }; then
  echo "Существующий $enabled не принадлежит установщику; настройте Nginx вручную." >&2
  exit 1
fi
had_site=0
if [[ -f "$site" ]]; then
  cp -p "$site" "$build_dir/nginx-previous.conf"
  cp -p "$site" "/var/backups/tarkov-squad/nginx-$(date -u +%Y%m%dT%H%M%SZ)-$$.conf"
  had_site=1
fi
had_link=0
[[ -L "$enabled" ]] && had_link=1
install -m 0644 "$bundle_dir/nginx-http.conf" "$site"
ln -sfn "$site" "$enabled"
if ! nginx -t; then
  if (( had_site )); then cp -p "$build_dir/nginx-previous.conf" "$site"; else rm -f -- "$site"; fi
  if (( ! had_link )); then rm -f -- "$enabled"; fi
  echo 'Конфигурация Nginx не прошла проверку и восстановлена.' >&2
  exit 1
fi
systemctl enable --now nginx
systemctl reload nginx
install -d -m 0755 /var/www/tarkov-squad-acme
cert_args=(certonly --webroot -w /var/www/tarkov-squad-acme --non-interactive --agree-tos --keep-until-expiring -d tarkov.koddona.ru)
if [[ -n "${TARKOV_CERT_EMAIL:-}" ]]; then
  cert_args+=(--email "$TARKOV_CERT_EMAIL")
else
  cert_args+=(--register-unsafely-without-email)
fi
if ! certbot "${cert_args[@]}"; then
  if (( had_site )); then cp -p "$build_dir/nginx-previous.conf" "$site"; else rm -f -- "$site"; fi
  if (( ! had_link )); then rm -f -- "$enabled"; fi
  nginx -t && systemctl reload nginx
  echo 'Не удалось получить сертификат. Проверьте DNS и доступность порта 80, затем повторите установку.' >&2
  exit 1
fi
cp -p "$site" "$build_dir/nginx-http.conf"
install -m 0644 "$bundle_dir/nginx-https.conf" "$site"
if ! nginx -t; then
  cp -p "$build_dir/nginx-http.conf" "$site"
  echo 'HTTPS-конфигурация Nginx не прошла проверку; восстановлена HTTP-конфигурация.' >&2
  exit 1
fi
systemctl reload nginx
install -d -m 0755 /etc/letsencrypt/renewal-hooks/deploy
install -m 0755 "$bundle_dir/certbot-reload-nginx.sh" /etc/letsencrypt/renewal-hooks/deploy/tarkov-squad-reload-nginx
if systemctl list-unit-files certbot.timer --no-legend | grep -q '^certbot.timer'; then
  systemctl enable --now certbot.timer
else
  echo 'Не найден certbot.timer; настройте автоматическое продление сертификата.' >&2
  exit 1
fi
if ! curl --noproxy '*' --silent --fail --max-time 5 --resolve tarkov.koddona.ru:443:127.0.0.1 https://tarkov.koddona.ru/health >/dev/null; then
  echo 'Локальная HTTPS-проверка не прошла; проверьте Nginx и сертификат.' >&2
  exit 1
fi
echo 'HTTPS настроен; /health проверен локально, certbot.timer включён.'
echo 'Проверьте доступность 443 извне. Защита учётных записей ещё не реализована.'
