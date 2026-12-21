# Настройки сервера

Сервер принимает параметры командной строки; отдельный JSON/YAML-конфиг пока не реализован.

```bash
party-server -listen 127.0.0.1 -port 8765 -data /var/lib/tarkov-squad
```

Эти параметры используются в `tarkov-squad.service`. После изменения установленного unit-файла выполните `sudo systemctl daemon-reload` и `sudo systemctl restart tarkov-squad`.

`-admin`, `-webui`, `-console` и `-dev` по умолчанию выключены. Не открывайте административные интерфейсы в публичную сеть. TLS настраивается Nginx, секреты и ключи остаются на сервере.
