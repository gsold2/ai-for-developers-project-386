# Contributing

## Стек

- **Окружение:** mise, Node.js 26.15.0, pnpm 12.29.0, pnpm workspaces (`@call-calendar/*`, общие версии через catalog).
- **Бэкенд:** Fastify 5.12, TypeScript 7.0.2, порт `8080`.
- **Фронтенд:** Vite 8.4, React 19.3, TypeScript 7.0.2, Mantine 9.9, dev-сервер `localhost:5173`.
- **Контракт и SDK:** TypeSpec 1.19 → OpenAPI 3.0 → @hey-api/openapi-ts 0.99 → клиентский SDK, типы и JSON-схемы контракта на TypeScript 6.0.3.
- **Качество кода:** Oxlint 1.98 с `--type-aware` (бэкенд `oxlint-tsgolint` 7.0.2009), oxfmt 0.83, Vitest 5.1, Playwright Test 1.66.1 (Chromium), hk и commitlint.
- **CI:** GitHub Actions, проверка 6 workflow через jactionlint (кроме `hexlet-check.yml`).

### TypeScript

В проекте зафиксированы две версии TypeScript:

- `apps/api` и `apps/web` используют **TypeScript 7.0.2** (именованный catalog `typescript-7` в `pnpm-workspace.yaml`);
- корневой пакет, `@call-calendar/sdk` и генератор `@hey-api/openapi-ts` используют **TypeScript 6.0.3** (основной catalog `typescript:`).

Такое разделение выбрано после проверки TypeScript 7.0.2: `tsc --noEmit`, сборка и тесты в приложениях проходят на TS 7, а генерация SDK воспроизводимо работает с TS 6 в пакете SDK. Type-aware линтинг включён через `oxlint --type-aware` и `oxlint-tsgolint` 7.0.2009.

Проверка версий TypeScript по пакетам:

```bash
pnpm --filter @call-calendar/api exec tsc --version
pnpm --filter @call-calendar/web exec tsc --version
pnpm --filter @call-calendar/sdk exec tsc --version
```

## Установка

Требуется установленный mise. Для первичной установки инструментов, зависимостей, генерации файлов и git-хуков:

```bash
mise install
mise run setup
```

`mise install` устанавливает зафиксированные в `mise.toml` версии инструментов и запускает hook `postinstall` → `mise run setup`. Задача `setup` идемпотентна и выполняет:

- `pnpm install --frozen-lockfile`;
- `mise run generate`;
- `hk install --mise`.

Установка Chromium для браузерных E2E в `mise run setup` не входит. После первичной установки выполните:

```bash
mise run e2e:install
```

На Linux при нехватке системных библиотек используйте `pnpm exec playwright install --with-deps chromium`.

## Запуск

Локальный запуск API и фронтенда:

```bash
mise run dev
```

Команда запускает daemons `api` и `web`, печатает статус и URL и завершается с кодом `0`; сами сервисы продолжают работать:

- API: `http://127.0.0.1:8080`, health-check `/health`;
- фронтенд: `http://localhost:5173`, proxy `/health` и `/api` → `http://127.0.0.1:8080`.

Управление daemons:

```bash
mise daemons start
mise daemons status
mise daemons logs api
mise daemons logs web
mise daemons stop api
mise daemons stop web
mise daemons stop
```

Долгоживущие задачи `mise run dev:api` и `mise run dev:web` также можно запускать напрямую.

## Проверки

Перед завершением любого изменения обязательно выполните:

```bash
mise run check
```

`mise run check` — единая точка входа локально и в CI (`.github/workflows/ci.yml`). Она включает:

1. проверку формата (`oxfmt --check .`);
2. type-aware линтер (`oxlint --type-aware --deny-warnings .`);
3. проверку типов (`tsc --noEmit`) по пакетам SDK, API и web и E2E (`e2e/tsconfig.json`);
4. проверку актуальности generated-файлов;
5. тесты Vitest;
6. сборку API и web;
7. браузерные E2E на Playwright Test;
8. `jactionlint` по шести workflow: `ci.yml`, `opencode.yml`, `opencode-triage.yml`, `opencode-review.yml`, `opencode-audit.yml` и `release-please.yml` (файл `hexlet-check.yml` не проверяется, так как его нельзя редактировать);
9. commitlint по диапазону новых коммитов через `scripts/check-commits.mjs`.

Браузерные E2E поднимают свежие API и web на портах `18080` и `15173` через Playwright `webServer` и не конфликтуют с `mise run dev`. Контракт сценария, оркестрация, настройки стабильности и требования к CI описаны в `docs/spec.md`. В CI Chromium ставится шагом `pnpm exec playwright install --with-deps chromium`, а при падении загружаются артефакты `playwright-report/` и `test-results/`.

Отдельные задачи:

```bash
mise run format           # применить форматирование oxfmt
mise run format:check     # проверить форматирование
mise run lint             # type-aware Oxlint
mise run typecheck        # tsc --noEmit по пакетам и E2E
mise run test             # Vitest
mise run e2e:install      # установить Chromium для браузерных E2E
mise run test:e2e         # браузерные E2E на Playwright Test
mise run build            # сборка API и web
mise run generate         # перегенерировать OpenAPI, SDK, типы и схемы
mise run generated:check  # проверить актуальность generated-файлов
mise run fix              # безопасные автоисправления oxfmt и oxlint --fix
mise run jactionlint      # проверить 6 workflow (кроме hexlet-check.yml)
mise run commits:check    # проверить сообщения новых коммитов
```

`mise run fix` применяет только безопасные автоисправления `oxfmt` и автоисправляемые правила `oxlint --fix`; неавтоисправляемые замечания нужно исправить вручную. Не отключайте lint-правила ради прохождения проверок. Inline `jactionlint ignore`-комментарии в workflow не используются; единственное согласованное исключение — `dangerous-triggers` для `.github/workflows/opencode.yml` в `.github/jactionlint.yaml` с ограниченным сроком действия, новые исключения допустимы только по согласованию.

### Generated-файлы

Сгенерированные файлы:

- `packages/contract/openapi.yaml`;
- `packages/sdk/src` — клиентский SDK, типы контракта (включая серверные типы сущностей, запросов, ответов и ошибок, которые использует `apps/api`) и JSON-схемы контракта `schemas.gen.ts` (доступны через subpath `@call-calendar/sdk/schemas`).

Они коммитятся, содержат заголовок `DO NOT EDIT`, исключены из `oxfmt`/`oxlint` и проверяются на актуальность в `mise run check`. Вручную их редактировать нельзя; в `apps/api` не дублируйте типы контракта, а импортируйте их как типы из `@call-calendar/sdk`. Меняйте исходники:

- `packages/contract/main.tsp` и `packages/contract/tspconfig.yaml` — контракт TypeSpec и настройки OpenAPI;
- `packages/sdk/openapi-ts.config.ts` — настройки генерации SDK.

После изменения исходников выполните `mise run generate` и закоммитьте обновлённые generated-файлы.

## OpenCode workflows

Workflow-файлы `.github/workflows/opencode*.yml` получают провайдера и модель OpenCode из repository variable `OPENCODE_MODEL` в формате `<provider>/<model>`. Значение по умолчанию в workflow не задаётся: если переменная не настроена, job завершается ошибкой до запуска OpenCode.

Смена провайдера или модели не требует изменения файлов репозитория — достаточно обновить `OPENCODE_MODEL`, совместимую с секретом `OPENCODE_API_KEY`:

```bash
gh variable set OPENCODE_MODEL \
  --repo gsold2/ai-for-developers-project-386 \
  --body 'opencode-go/deepseek-v4.1-flash'
```

Новое значение применяется к следующим запускам workflow.

## Устройство проекта

```text
apps/api/           @call-calendar/api — Fastify API
apps/web/           @call-calendar/web — Vite + React + Mantine
e2e/                браузерные E2E Playwright
packages/contract/  @call-calendar/contract — TypeSpec-контракт и openapi.yaml
packages/sdk/       @call-calendar/sdk — сгенерированные TypeScript SDK, типы и схемы
scripts/            служебные скрипты генерации и проверки коммитов
playwright.config.ts конфигурация браузерных E2E
mise.toml           версии инструментов, задачи, daemons и hooks
hk.pkl              git-хуки hk (pre-commit, pre-push, commit-msg)
pnpm-workspace.yaml pnpm workspaces и catalog версий
```

## Коммиты

Формат: `type(scope): summary` по **Conventional Commits**. Scope необязателен; без scope формат — `type: summary`.

- `type` пишется строчными буквами (проверяется commitlint);
- `scope` пишется строчными буквами по договорённости; список ниже — соглашение проекта;
- `summary` — короткое описание в повелительном наклонении с маленькой буквы, без точки в конце;
- заголовок коммита — не длиннее 100 символов; строки тела и сносок — не длиннее 100 символов;
- один коммит — одно логическое изменение; изменения в API и web лучше разбивать на отдельные коммиты;
- ломающие изменения помечаются `!`: `feat(api)!: change response format`;
- новые коммиты (реализация, документация, тесты, инфраструктура и обслуживание) содержат в теле сообщения строку `Refs #N`, ссылающуюся на тикет; для нескольких тикетов используйте отдельные строки `Refs #N`;
- правило `Refs #N` действует только для новых коммитов: существующие опубликованные и ещё не запушенные коммиты считаются legacy и не переписываются;
- автоматические коммиты, сгенерированные release-please, — исключение: они могут использовать scope `main`, не подпадают под список допустимых ручных scope и не требуют строки `Refs #N`.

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

Формат сообщения проверяется commitlint в `commit-msg` хуке и в `mise run check` (через `scripts/check-commits.mjs`). Merge-коммиты при проверке диапазона пропускаются; при squash/rebase итоговое сообщение коммита также должно соответствовать Conventional Commits.

## Git-хуки

`hk install --mise` устанавливает три хука:

- `pre-commit`: быстрые проверки staged-файлов — `oxfmt --check` и type-aware `oxlint`;
- `pre-push`: полный `mise run check`;
- `commit-msg`: проверка сообщения коммита через commitlint.
