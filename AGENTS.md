# AGENTS

Краткие правила для агентов. Подробности о стеке, командах и устройстве проекта — в [CONTRIBUTING.md](CONTRIBUTING.md).

## Команды

- Перед завершением изменения обязательно запустите `mise run check`.
- Запуск локально: `mise run dev` (API `http://127.0.0.1:8080`, web `http://localhost:5173`); остановка daemons — `mise daemons stop`.
- Тесты: `mise run test`; линтер: `mise run lint`; форматирование: `mise run format`.
- Генерация контракта и SDK: `mise run generate`.
- Первичная установка: `mise install` и `mise run setup`.

## Устройство

`apps/api` — Fastify API, `apps/web` — Vite + React + Mantine, `packages/contract` — TypeSpec и OpenAPI, `packages/sdk` — сгенерированный SDK. Задачи и версии инструментов описаны в `mise.toml`.

## Правила

- Коммиты — Conventional Commits (`type(scope): summary`).
- Не редактируйте вручную `packages/contract/openapi.yaml` и `packages/sdk/src`: меняйте исходники контракта/SDK и запускайте `mise run generate`.
- Не отключайте lint-правила ради прохождения проверок.
