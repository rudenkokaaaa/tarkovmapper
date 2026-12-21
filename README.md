# Tarkov Mapper

Tarkov Squad Mapper — Windows-клиент для Escape from Tarkov, карта с маркерами группы, сервер совместной работы и сайт проекта. Клиент написан на Go + Wails, интерфейс — React/TypeScript, сайт — Astro.

Проект находится в разработке. Текущие ограничения и незавершённые требования перечислены в [TASKS.md](TASKS.md) и [чеклисте](app/docs/release-development/RELEASE_CHECKLIST.md).

## Структура

| Каталог | Содержимое |
| --- | --- |
| `app/internal` | Логика клиента, карта и встроенные данные |
| `app/ui-wails` | Windows-приложение и React-интерфейс |
| `app/party-server` | Go-сервер группы и тесты |
| `app/website` | Исходники сайта |
| `app/deploy` | Скрипты установки и обновления сервера |
| `app/docs` | Документация и история изменений |
| `release` | Документация сборок и комплект серверных исходников |
| `tools/*.py` | Скрипты обновления снимков данных |

Компиляторы, кеши, зависимости, локальные базы, секреты и сгенерированные бинарные пакеты не хранятся в Git. Готовые EXE и архивы остаются в локальной папке `release`; в GitHub Releases они отдельно не опубликованы. Справочные сторонние репозитории перечислены в [UPSTREAM.md](UPSTREAM.md).

## Сборка Windows

Нужны Go 1.25 или совместимая более новая версия, Node.js 22.12+, npm, Wails CLI 2.15 и NSIS для установщика. Инструменты должны быть доступны в `PATH`; скрипт также поддерживает локальные установки в `tools`. Для запуска клиента нужен WebView2 Runtime.

```powershell
git clone https://github.com/rudenkokaaaa/tarkovmapper.git
cd tarkovmapper
go install github.com/wailsapp/wails/v2/cmd/wails@v2.15.0
# Добавьте каталог bin из `go env GOPATH` в PATH.
cd app
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\build.ps1 -Installer
```

Результат сборки: `release/windows`. Без `-Installer` собирается переносимый клиент.

## Сервер и сайт

```powershell
cd app/party-server
go test ./...
go build ./cmd/server
```

SQLite требует включённого CGO и C-компилятора. Установка Ubuntu описана в [app/deploy/README.md](app/deploy/README.md).

```powershell
cd app/website
npm ci
npm test
npm run build
```

Команды выше запускаются из корня репозитория в отдельных терминалах. Сборка сайта создаёт `app/website/dist`.

## Документация

- [Руководство пользователя](app/docs/release-development/USER_GUIDE.md)
- [Архитектура](app/docs/release-development/ARCHITECTURE.md)
- [Безопасность](app/docs/release-development/SECURITY.md)
- [Обновления клиента](app/docs/CLIENT_UPDATES.md)
- [Изменения версии 1.0.12](app/docs/RELEASE_1.0.12.md)

Исходная лицензия MIT и уведомление об авторских правах сохранены в [LICENSE](LICENSE). История исходного проекта: [UPSTREAM_README.md](app/docs/UPSTREAM_README.md).
