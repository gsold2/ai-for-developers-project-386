# AGENTS

Краткие правила для агентов. Подробности о стеке, командах и устройстве проекта — в [CONTRIBUTING.md](CONTRIBUTING.md).

## Команды

- Перед завершением изменения обязательно запустите `mise run check`.
- Запуск локально: `mise run dev` (API `http://127.0.0.1:8080`, web `http://localhost:5173`); остановка daemons — `mise daemons stop`.
- Тесты: `mise run test` (Vitest) и `mise run test:e2e` (Playwright); установка браузера — `mise run e2e:install`; линтер: `mise run lint`; форматирование: `mise run format`.
- Генерация контракта, SDK, серверных типов и схем контракта: `mise run generate`.
- Первичная установка: `mise install` и `mise run setup`.

## Устройство

`apps/api` — Fastify API, `apps/web` — Vite + React + Mantine, `e2e` — браузерные E2E Playwright (конфигурация — корневой `playwright.config.ts`), `packages/contract` — TypeSpec и OpenAPI, `packages/sdk` — сгенерированный SDK, типы контракта (их также использует `apps/api`) и схемы контракта. Задачи и версии инструментов описаны в `mise.toml`.

## Правила

- Не редактируйте вручную `packages/contract/openapi.yaml` и `packages/sdk/src`: меняйте исходники контракта/SDK и запускайте `mise run generate`.
- Не дублируйте вручную типы сущностей, запросов, ответов и ошибок контракта в `apps/api`: импортируйте их как типы из `@call-calendar/sdk`.
- Не отключайте lint-правила ради прохождения проверок. Inline `jactionlint ignore`-комментарии в workflow не используются; согласованное исключение — `dangerous-triggers` для `.github/workflows/opencode.yml` в `.github/jactionlint.yaml` (ограничено сроком действия).

## Коммиты

Формат: `type(scope): summary` по Conventional Commits. Scope необязателен; без scope формат — `type: summary`.

- `type` пишется строчными буквами (проверяется commitlint).
- `scope` пишется строчными буквами по договорённости; список ниже — соглашение проекта.
- `summary` — короткое описание в повелительном наклонении с маленькой буквы, без точки в конце.
- Заголовок коммита — не длиннее 100 символов. Строки тела и сносок — не длиннее 100 символов.
- Один коммит — одно логическое изменение; изменения в API и web лучше разбивать на отдельные коммиты.
- Ломающие изменения помечаются `!`: `feat(api)!: change response format`.
- Новые коммиты (реализация, документация, тесты, инфраструктура и обслуживание) содержат в теле сообщения строку `Refs #N`, ссылающуюся на тикет; для нескольких тикетов используйте отдельные строки `Refs #N`.
- Правило `Refs #N` действует только для новых коммитов: существующие опубликованные и ещё не запушенные коммиты считаются legacy и не переписываются.
- Автоматические коммиты, сгенерированные release-please, — исключение: они могут использовать scope `main`, не подпадают под список допустимых ручных scope и не требуют строки `Refs #N`.

Допустимые типы:

- `feat` — новая функциональность;
- `fix` — исправление ошибки;
- `refactor` — рефакторинг без изменения поведения;
- `perf` — улучшение производительности;
- `test` — тесты;
- `docs` — документация;
- `build` — сборка, конфигурация сборки и зависимости;
- `ci` — GitHub Actions и CI;
- `chore` — служебные изменения;
- `style` — только форматирование;
- `revert` — откат изменений.

Допустимые scope для ручных коммитов (соглашение проекта):

- `api` — `apps/api`;
- `web` — `apps/web`;
- `contract` — `packages/contract`, включая TypeSpec и перегенерированные контракт/SDK;
- `sdk` — конфигурация и код `packages/sdk`;
- `docs` — `docs/` и `README.md`;
- `tooling` — `mise.toml`, `scripts/`, конфиги линтера/форматтера и служебные инструменты;
- `deps` — зависимости и `pnpm-lock.yaml`.

Scope не указывается для глобальных изменений: `docs: ...`, `ci: ...`, `chore: ...`.

Примеры:

```text
feat(api): add booking cancellation
fix(api): reject empty guest name
feat(web): add booking form
refactor(api): extract booking validation
test(api): add conflict scenario
ci: add opencode github workflows
chore(tooling): update jactionlint task
build(deps): update vitest
```

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues (`gsold2/ai-for-developers-project-386`). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role triage vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout. See `docs/agents/domain.md`.
