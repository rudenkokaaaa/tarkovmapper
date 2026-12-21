# Сборка

Исходники находятся в `E:\TARKOMAPPER\app`. Текущая рабочая копия не содержит `.git`. Снимок перед изменениями: `test-runtime/source-before-20261216.tar.gz`, без node_modules и бинарников.

```powershell
cd E:\TARKOMAPPER\app
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\build.ps1 -Installer
```

Нужны Go 1.25, Node.js/npm, Wails 2.15 и NSIS. Локальные инструменты ищутся в `tools`. NSIS 3.11 загружен из зеркала Tauri, SHA-256 сверена с опубликованным значением SourceForge: `c7d27f780ddb6cffb4730138cd1591e841f4b7edb155856901cdf5f214394fa1`. Источники: https://sourceforge.net/projects/nsis/files/NSIS%203/3.11/nsis-3.11.zip/download и https://github.com/tauri-apps/binary-releases/releases/tag/nsis-3.11.

Скрипт проверяет Go-клиент, frontend и собирает Windows. Сервер проверяется отдельно в `app/party-server`: `CGO_ENABLED=1 go test ./...`; нужен C-компилятор. На этой Windows использован Zig CC с кешами внутри `tools`.

Сайт: `cd website`, `npm ci`, затем `ASTRO_TELEMETRY_DISABLED=1 npm test` и `npm run build`. В PowerShell задайте `$env:ASTRO_TELEMETRY_DISABLED='1'`. Результат — `website/dist`.

`-SkipTests` пропускает проверки только для повторной упаковки уже проверенных исходников. `-Installer` включает NSIS. Промежуточный EXE находится в `app/ui-wails/build/bin`. SHA-256 подтверждает целостность, а не подпись автора. Подписание Windows-сборки не выполнено.
