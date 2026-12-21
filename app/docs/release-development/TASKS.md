Server deployment updated 2026-12-16: see docs/SERVER_DEPLOYMENT.md. Protocol 2 live; production rows preserved; backup checksum verified.

# Текущие проверяемые задачи

Исходный полный список сохранён в `E:\TARKOMAPPER\TASKS.md`; задание из 43 разделов сохранено в `test-runtime/RELEASE_REQUEST_20261216.txt`. Статусы ниже относятся к конкретным изменениям, а не означают принятие всего раздела.

| ID | Требование | Статус | Реализация | Проверка / результат |
|---|---|---|---|---|
| SEC-01 | Сервер генерирует личность аккаунта | Проверено автоматическими тестами | party-server/internal/storage/auth.go | TestAccountSessionLifecycle — успешно |
| SEC-02 | Хеширование паролей | Проверено автоматическими тестами | storage/auth.go | Неверный пароль отклонён, plaintext не сохранён |
| SEC-03 | Access/refresh, ротация и отзыв | Проверено автоматическими тестами | storage/auth.go | Истечение, отзыв, refresh replay — успешно |
| SEC-04 | Проверка WebSocket и подмены ID | Проверено автоматическими тестами | cmd/server, hub | TestWebSocketRejectsMissingRevokedAndForgedIdentity — успешно |
| SEC-05 | Защищённое хранение клиента | Проверено автоматическими тестами | internal/credentials, app_account.go | DPAPI roundtrip и повреждение — успешно |
| SEC-06 | Ограничения входящих сообщений | Реализовано | hub, auth/http.go | Лимиты заданы; нагрузочная приёмка не выполнена |
| SEC-07 | Снимок перед миграцией | Проверено автоматическими тестами | storage/storage.go | TestLegacyIdentityCannotClaimAccountAndMigrationBackup — успешно |
| SEC-08 | Восстановление старого владельца | Не реализовано | — | Старые данные сохранены, автоматически доступ не выдаётся |
| PRIV-01 | Удалить стороннюю передачу позиции | Реализовано | integration.go | Нет запуска стороннего соединения и отправки позиции в рабочем пути |
| PRIV-02 | Отключить внешний экспорт квестовых событий | Реализовано | integration.go | Автоматический tracker отключён |
| RAID-01 | Явное согласие и общий код рейда | Проверено автоматическими тестами | models, hub, central_client, PartyCentral | TestPositionRequiresConsentAndSameRaidSession — успешно |
| RAID-02 | Снять согласие и очистить старые маркеры | Реализовано | app_party_central, overlay, integration | Серверный отзыв проверен; реальная игра не проверена |
| MAP-01 | Раздельные слои карты и маркеров | Проверено автоматическими тестами | localmap.html | Браузерная проверка отсутствия перерисовки terrain при позиции |
| MAP-02 | Карта на основном экране | Реализовано | frontend/pages/Map.tsx | TypeScript/Vite успешно; оконная приёмка частичная |
| MAP-03 | Старение и расстояния | Реализовано | localmap.html | Интервалы пока фиксированы, полная настройка открыта |
| DIAG-01 | Обезличенный отчёт | Проверено автоматическими тестами | app_diagnostics, Diagnostics.tsx | Проверка отсутствия путей и секретных полей успешна |
| LOCAL-01 | Посторонние Origin и Host | Проверено автоматическими тестами | overlay/server.go | TestLocalWindowOrigin — успешно |
| OPS-01 | Скрипты install/update/backup/restore/uninstall | Требует ручной приёмки | app/deploy | Bash-синтаксис проверен; Ubuntu/rollback не запускались |
| WEB-01 | Зависимости и сайт продукта | Проверено автоматическими тестами | app/website | 2 теста и Astro build успешны |
| BUILD-01 | EXE и установщик | Реализовано | build.ps1, NSIS | Пересборка успешна; чистая Windows не проверена |

Все остальные требования исходного списка остаются открытыми. Составные требования не отмечаются завершёнными по наличию отдельных файлов. Критические незавершённые блоки перечислены в RELEASE_CHECKLIST.md.
