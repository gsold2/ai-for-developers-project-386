# Исследование: интеграция Playwright Test со стеком проекта

Дата проверки: 2026-12-22. Все версии и поведение сверены с первоисточниками: npm registry, документацией и исходниками Playwright v1.66.1, документацией Node.js, pnpm, Oxc и GitHub Actions, а также с установленным `jactionlint` 2.7.1.

## 1. Версии и совместимость со стеком

### Актуальная стабильная версия

- Последняя стабильная версия `@playwright/test` в npm — **1.66.1** (dist-tag `latest`; опубликована 2026-12-17). `next` — `1.67.0-alpha-2026-12-22`, `beta` — `1.66.0-beta-1797548503000`.
  - Источник: https://registry.npmjs.org/@playwright/test/latest (и `npm view @playwright/test version dist-tags`).
- `@playwright/test@1.66.1` зависит только от `playwright@1.66.1`; `playwright@1.66.1` зависит от `playwright-core@1.66.1`. Поле `engines` у всех трёх пакетов — `node >=20`; `peerDependencies` и зависимость от `typescript` отсутствуют.
  - Источник: https://registry.npmjs.org/@playwright/test/1.66.1 и `npm view ... engines dependencies peerDependencies`.
- В `package.json` пакетов нет `install`/`postinstall`-скриптов: `pnpm install` не скачивает браузеры, для этого нужен отдельный вызов CLI `playwright install`.
  - Источник: `npm view @playwright/test@1.66.1 scripts`, `npm view playwright@1.66.1 scripts`, `npm view playwright-core@1.66.1 scripts` (пустые), документация Playwright https://playwright.dev/docs/browsers#install-browsers.

### Node.js 26.15.0

- Официальные системные требования Playwright: **Node.js latest 22.x, 24.x или 26.x**. Node.js 26.15.0 входит в поддерживаемую ветку.
  - Источник: https://playwright.dev/docs/intro#system-requirements.
- В release notes 1.65 зафиксировано, что Playwright больше не тестируется на Node.js 20 и требует Node.js 22, 24 или 26. `engines: node >=20` в npm-пакете — более мягкое формальное ограничение, чем реальная матрица тестирования.
  - Источник: https://playwright.dev/docs/release-notes#version-165 (Announcements).
- Playwright использует `module.registerHooks()` при его наличии, иначе асинхронный ESM-loader. В Node.js 26.15 доступен синхронный `module.registerHooks()`.
  - Источник: https://github.com/microsoft/playwright/blob/v1.66.1/packages/playwright/src/transform/transform.ts (функция `registerESMLoader`) и https://nodejs.org/api/module.html#moduleregisterhooksoptions.

### pnpm 12.29.0 и catalog

- Playwright официально документирует работу с pnpm: установка `pnpm create playwright`, запуск `pnpm exec playwright test`, просмотр отчёта `pnpm exec playwright show-report`. Специальных peer-зависимостей или требований к pnpm у `@playwright/test` нет.
  - Источник: https://github.com/microsoft/playwright/blob/v1.66.1/docs/src/intro-js.md (Tabs pnpm) и https://playwright.dev/docs/intro.
- `pnpm@12.29.0` требует `node >=18`, то есть совместим с Node.js 26.15.0.
  - Источник: `npm view pnpm@12.29.0 engines`.
- `pnpm exec` добавляет `node_modules/.bin` в `PATH` и запускает установленный локально бинарник; для команд из зависимостей проекта следует использовать его.
  - Источник: https://pnpm.io/cli/exec.
- Версии можно хранить в workspace-каталоге `catalog` в `pnpm-workspace.yaml` и ссылаться в `package.json` как `"catalog:"`. У `pnpm add` есть флаг `--save-catalog` (пишет версию в default catalog и `catalog:` в `package.json`) и `--save-catalog-name <name>` для именованного каталога.
  - Источник: https://pnpm.io/catalogs и вывод `pnpm add --help` (pnpm 12.29.0).

### TypeScript 7.0.2 и ESM (`"type": "module"`)

- У `@playwright/test` нет зависимости от пакета `typescript`: Playwright **не вызывает установленный `tsc`** для запуска тестов. TypeScript-конфиг и тесты транслируются собственным загрузчиком Playwright через Babel (`@babel/preset-typescript`); типы при этом не проверяются. Поэтому TypeScript 7.0.2 не конфликтует с рантайм-трансформацией Playwright.
  - Источник: https://github.com/microsoft/playwright/blob/v1.66.1/packages/playwright/src/transform/babelBundle.ts ( `babelTransformOptions`, `@babel/preset-typescript`) и https://playwright.dev/docs/test-typescript#introduction.
- Playwright читает `tsconfig.json` для каждого загружаемого файла, поднимаясь по каталогам до ближайшего `tsconfig.json`/`jsconfig.json`. Поддерживаются только `allowJs`, `baseUrl`, `paths`, `jsx`, `jsxFactory`, `jsxFragmentFactory`, `jsxImportSource`, `useDefineForClassFields`, `references`, `extends`; `target` влияет только на значение `useDefineForClassFields` по умолчанию. Остальные настройки (например, `module`, `moduleResolution`, `verbatimModuleSyntax`, `isolatedModules` из `tsconfig.base.json`) используются `tsc`/Oxlint, но не загрузчиком Playwright.
  - Источник: https://playwright.dev/docs/test-typescript#tsconfigjson, https://github.com/microsoft/playwright/blob/v1.66.1/packages/playwright/src/transform/tsconfig-loader.ts и `validateTsConfig` в `transform.ts`.
- `target: "ES2024"` из `tsconfig.base.json` означает `useDefineForClassFields: true` по правилам Playwright/TypeScript (включено для `ES2022` и новее). Это важно для классов с parameter properties.
  - Источник: https://playwright.dev/docs/test-typescript#tsconfig-class-fields и `targetUsesDefineForClassFields` в `transform.ts`.
- ESM-пакет с `"type": "module"` поддерживается: Playwright определяет модульность файла по ближайшему `package.json` (`type === "module"`) либо расширению `.mjs`/`.mts`; ESM-поддержка TypeScript-тестов включена по умолчанию с версии 1.21. В `exports` пакетов есть условия `import` и `require`.
  - Источник: https://playwright.dev/docs/release-notes#version-121, https://github.com/microsoft/playwright/blob/v1.66.1/packages/playwright/src/util.ts (`fileIsModule`, `folderIsModule`), https://github.com/microsoft/playwright/blob/v1.66.1/packages/playwright/package.json (`exports`), `requireOrImport` в `transform.ts`.
- Важно: `tsconfig` из конфига Playwright применяется к тестам, reporter'ам и т. п., но **не** к загрузке самого `playwright.config.ts` и импортируемых им файлов; для них действует обычное разрешение tsconfig по расположению файла (или `--tsconfig` CLI).
  - Источник: https://playwright.dev/docs/test-typescript#tsconfig-resolution.
- Playwright не проверяет типы и запускает тесты даже при ошибках компиляции TypeScript; документация рекомендует отдельно запускать `tsc --noEmit` (локально можно `--watch`).
  - Источник: https://playwright.dev/docs/test-typescript#introduction.

## 2. Установка и браузеры

### Локальная установка

Рекомендуемая последовательность для этого проекта:

```bash
# 1. Зафиксировать @playwright/test в devDependencies и catalog
pnpm add -Dw --save-catalog @playwright/test@1.66.1
# либо вручную: "@playwright/test": 1.66.1 в catalog pnpm-workspace.yaml
# и "@playwright/test": "catalog:" в devDependencies корневого package.json
pnpm install

# 2. Установить только Chromium (по умолчанию скачивает Chromium + headless shell + ffmpeg)
pnpm exec playwright install chromium

# 3. Если на Linux не хватает системных библиотек:
pnpm exec playwright install --with-deps chromium
# или отдельно:
pnpm exec playwright install-deps chromium
```

- `pnpm exec playwright install chromium` — установка браузеров; `--with-deps` объединяет установку браузера и системных зависимостей (`install-deps`).
  - Источник: https://playwright.dev/docs/browsers#install-browsers, https://playwright.dev/docs/browsers#install-system-dependencies.
- Браузеры кешируются вне репозитория: Linux `~/.cache/ms-playwright`, macOS `~/Library/Caches/ms-playwright`, Windows `%USERPROFILE%\AppData\Local\ms-playwright`. Путь можно переопределить `PLAYWRIGHT_BROWSERS_PATH`; `PLAYWRIGHT_BROWSERS_PATH=0` кладёт браузеры в `node_modules/playwright-core/.local-browsers` (hermetic install).
  - Источник: https://playwright.dev/docs/browsers#managing-browser-binaries и https://playwright.dev/docs/browsers#hermetic-install.
- Официально поддерживаемые ОС: Windows 11+, macOS 14+, Debian 12/13, Ubuntu 22.04/24.04/26.04 (x86-64 или arm64).
  - Источник: https://playwright.dev/docs/intro#system-requirements.
- `install chromium` без флага ставит обычный Chromium и отдельный Chromium headless shell; если тесты всегда идут headless и `channel` не задан, можно использовать `--only-shell`, чтобы не скачивать полный Chromium. Для нового headless-режима с `channel: 'chromium'` наоборот доступен `--no-shell`.
  - Источник: https://playwright.dev/docs/browsers#chromium-headless-shell и https://playwright.dev/docs/browsers#chromium-new-headless-mode.
- Обновление Playwright может требовать повторного `playwright install`, так как версии браузеров привязаны к версии Playwright.
  - Источник: https://playwright.dev/docs/browsers#introduction.

### CI (GitHub Actions)

После установки Node.js/pnpm (в проекте это делает `jdx/mise-action`, версии зафиксированы в `mise.toml`) и зависимостей:

```yaml
- name: Install dependencies
  run: pnpm install --frozen-lockfile
- name: Install Chromium
  run: pnpm exec playwright install --with-deps chromium
# Для CI только с headless shell допустимо:
# run: pnpm exec playwright install --with-deps --only-shell
- name: Run checks
  run: mise run check
```

- Официальный рецепт CI Playwright: `npm ci` → `npx playwright install --with-deps` → `npx playwright test`. Для проекта с pnpm это `pnpm install --frozen-lockfile` и `pnpm exec playwright install --with-deps chromium`.
  - Источник: https://playwright.dev/docs/ci#introduction, https://playwright.dev/docs/ci#github-actions.
- `ubuntu-latest` с `--with-deps` сам ставит системные библиотеки через apt; на чистом runner'е это нужно делать при каждом запуске.
  - Источник: https://playwright.dev/docs/browsers#install-system-dependencies и https://playwright.dev/docs/ci#caching-browsers.
- Размер браузеров:
  - Документация Playwright приводит ориентир «few hundred megabytes» и пример `du`: Chromium 281M, Firefox 187M, WebKit 180M (распакованные каталоги, версии зависят от релиза).
    - Источник: https://playwright.dev/docs/browsers#managing-browser-binaries.
  - Для `@playwright/test@1.66.1` (`browsers.json`: Chromium 161.0.8219.4) архивы по `HEAD` с CDN: `chrome-linux64.zip` — 218 035 902 байта (~208 MiB), `chrome-headless-shell-linux64.zip` — 138 014 538 байт (~132 MiB). Это только сжатые загрузки; после распаковки и установки системных пакетов объём больше. `--only-shell` исключает загрузку полного Chromium.
    - Источник: https://github.com/microsoft/playwright/blob/v1.66.1/packages/playwright-core/browsers.json и `curl -I https://cdn.playwright.dev/builds/cft/161.0.8219.4/linux64/chrome-linux64.zip` / `.../chrome-headless-shell-linux64.zip`.
- Кеширование браузеров в GitHub Actions:
  - Playwright **не рекомендует** кешировать браузеры: время восстановления кеша сопоставимо со скачиванием, а системные зависимости Linux всё равно не кешируются и должны устанавливаться на runner'е.
  - Если кешировать всё же нужно: кешировать каталог браузеров (`~/.cache/ms-playwright` на Linux) с ключом, зависящим от версии Playwright (например, hash `pnpm-lock.yaml` или результата `pnpm list @playwright/test --depth=0`). `actions/cache` нужно пинить по полному SHA из-за `jactionlint`.
    - Источник: https://playwright.dev/docs/ci#caching-browsers и https://playwright.dev/docs/browsers#managing-browser-binaries.
  - Текущий стабильный `actions/cache` — v6.1.0 (2026-06-26), но для этого workflow достаточно решения «не кешировать» по рекомендации Playwright.
    - Источник: https://github.com/actions/cache/releases/tag/v6.1.0.

## 3. `webServer`: несколько процессов, readiness и `reuseExistingServer`

- `webServer` в `playwright.config.ts` принимает **массив** конфигураций — можно одновременно поднять API и Vite. Top-level `webServer` запускается независимо от выбранных проектов; с версии 1.66 есть также `testProject.webServer`, который стартует только при запуске соответствующего проекта (и зависящих от него).
  - Источник: https://playwright.dev/docs/test-webserver#multiple-web-servers и https://playwright.dev/docs/release-notes#version-166.
- Поля сервера:
  - `command` — shell-команда запуска;
  - `cwd` — рабочая директория, по умолчанию директория конфига;
  - `env` — переменные окружения; по умолчанию наследуется `process.env` и добавляется `PLAYWRIGHT_TEST=1`;
  - `url` — URL готовности; готовым считается ответ со статусом `2xx`, `3xx`, `400`, `401`, `402` или `403`;
  - `port` — **deprecated**, вместо него рекомендуется `url`; ждёт открытия TCP-порта;
  - `wait` — альтернатива/дополнение: ждать совпадения regex в `stdout`/`stderr` (именованные группы попадают в `process.env`); если заданы и `url`, и `wait`, достаточно срабатывания любого;
  - `timeout` — ожидание старта, по умолчанию 60 000 мс;
  - `reuseExistingServer` — если `true`, переиспользует уже отвечающий сервер на `url`/`port`, иначе запускает команду; если `false`, бросает ошибку при уже занятом `url`/`port`;
  - `stdout` по умолчанию `ignore`, `stderr` по умолчанию `pipe`;
  - `gracefulShutdown` по умолчанию не задан — группа процессов принудительно убивается `SIGKILL`; можно задать `{ signal: 'SIGTERM', timeout: 500 }`.
  - Источник: https://playwright.dev/docs/test-webserver#configuring-a-web-server (таблица свойств), https://github.com/microsoft/playwright/blob/v1.66.1/docs/src/test-webserver-js.md.
- Для этого проекта готовность можно проверять так:
  - API: `GET http://127.0.0.1:8080/health` возвращает `200` и `{ "status": "ok" }` (`apps/api/src/app.ts`);
  - web: `http://localhost:5173/` отдаёт Vite-страницу (`200`); Vite настроен на `host: "localhost"`, `port: 5173`, `strictPort: true`, proxy `/health` и `/api` → `http://127.0.0.1:8080` (`apps/web/vite.config.ts`).
- `reuseExistingServer: !process.env.CI` — типичная настройка из документации Playwright: локально переиспользует dev-сервер, в CI требует запускать свежие процессы. Для требования «свежие API и web на каждый прогон» одного `!process.env.CI` недостаточно: локально при запущенных `mise run dev` daemons тест подключится к старым in-memory данным. Нужно либо останавливать daemons/использовать `reuseExistingServer: false` (тогда занятые порты дадут ошибку), либо согласовать отдельные порты в тикете об оркестрации. API читает `HOST` и `PORT` из окружения (по умолчанию `127.0.0.1:8080`), а Vite жёстко задаёт `5173` и proxy на `8080` — это ограничение для выбора портов.
  - Источник: https://playwright.dev/docs/test-webserver#configuring-a-web-server, `apps/api/src/server.ts`, `apps/web/vite.config.ts`.
- Полезные для CI настройки из официального базового примера: `forbidOnly: !!process.env.CI`, `retries: process.env.CI ? 2 : 0`, `workers: process.env.CI ? 1 : undefined` (документация рекомендует `workers: 1` в CI для стабильности), `globalTimeout`, `use.baseURL`, `use.trace: 'on-first-retry'`.
  - Источник: https://playwright.dev/docs/test-configuration#basic-configuration и https://playwright.dev/docs/ci#workers, https://playwright.dev/docs/ci#global-timeout.

## 4. TypeScript-конфиг, `tsc --noEmit`, Oxlint/Oxfmt и `.gitignore`

### Взаимодействие с `tsc --noEmit`

- Playwright не проверяет типы; `mise run typecheck` сейчас запускает `tsc --noEmit` только для `@call-calendar/sdk`, `@call-calendar/api`, `@call-calendar/web`. Корневой `tsconfig.json` содержит `"files": []`, поэтому новые E2E-тесты вне этих пакетов не будут проверены типами, пока для них не добавят отдельный `tsconfig.json` (документация Playwright рекомендует отдельный `tsconfig.json` в каталоге тестов) и отдельный вызов `tsc --noEmit` в `mise run typecheck`/`mise run check`.
  - Источник: `mise.toml`, `tsconfig.json`, `apps/*/tsconfig.json`, https://playwright.dev/docs/test-typescript#tsconfigjson.
- Playwright для загрузки тестов сам находит ближайший `tsconfig.json`; `include`/`exclude` им не используются (только `compilerOptions` и `references`). Он не применяет `module`/`moduleResolution` из `tsconfig.base.json`, поэтому рантайм-поведение ESM определяет `"type": "module"` в `package.json` и загрузчик Playwright, а не настройки `module` для `tsc`.
  - Источник: `transform.ts`, `tsconfig-loader.ts`, https://playwright.dev/docs/test-typescript#tsconfigjson.

### Тест-дискавери и размещение

- По умолчанию Playwright ищет файлы по маске `**/*.@(spec|test).?(c|m)[jt]s?(x)`. Если не задать `testDir`, корнем считается директория конфига, и Playwright может подхватить существующие Vitest-файлы (`apps/api/test/*.test.ts`, `apps/web/src/App.test.tsx`), потому что они подходят под `*.test.ts(x)`.
  - Источник: https://playwright.dev/docs/test-configuration#filtering-tests и `testMatch`/`testDir` в `packages/playwright/src/common/config.ts` (`v1.66.1`).
- Поэтому E2E-тесты стоит размещать в отдельном каталоге (например, `e2e/`) и явно указывать `testDir` в `playwright.config.ts`; Vitest-конфиги уже ограничены `src/**/*.test.{ts,tsx}` и `test/**/*.test.ts`, так что отдельный `e2e/*.spec.ts` не попадёт в Vitest.
  - Источник: `apps/api/vitest.config.ts`, `apps/web/vitest.config.ts`, https://playwright.dev/docs/test-configuration#basic-configuration.

### Oxlint и Oxfmt

- `mise run lint` запускает `oxlint --type-aware --deny-warnings .`; `mise run format:check` — `oxfmt --check .`.
- Oxlint автоматически игнорирует при обходе файлы, исключённые `.gitignore` (глобальный gitignore не читается), но явно указанный файл всё равно проверяется; рекомендуется дублировать игноры в `ignorePatterns` конфига. Oxfmt также уважает `.gitignore` при обходе, но явно указанный файл всё равно может отформатировать; `ignorePatterns` — рекомендуемый способ.
  - Источник: https://oxc.rs/docs/guide/usage/linter/ignore-files и https://oxc.rs/docs/guide/usage/formatter/ignore-files.
- В текущих `.oxlintrc.json`/`.oxfmtrc.json` уже перечислены `node_modules`, `dist`, `coverage`, `*.tsbuildinfo`, а `.oxfmtrc.json` дополнительно игнорирует `docs/**` и `.github/**`. Для артефактов Playwright в оба ignore-списка (и в `.gitignore`) стоит добавить как минимум `test-results/`, `playwright-report/`, `blob-report/`.
  - Источник: `.oxlintrc.json`, `.oxfmtrc.json`, `.gitignore`; выводы Playwright об именах каталогов ниже.
- Oxlint type-aware использует `oxlint-tsgolint` 7.0.2009, который работает на Go-реализации TypeScript 7.0. Для type-aware информации E2E-файлы должны попадать в TypeScript-проект (tsconfig); файлы без соответствующего tsconfig получают меньше тип информации. При `--type-check` Oxlint проверяет только файлы, которые линтит, а полную проверку проекта всё равно делает `tsc --noEmit`.
  - Источник: https://oxc.rs/docs/guide/usage/linter/type-aware (разделы TypeScript compatibility, Monorepos and build outputs, Type checking diagnostics) и `CONTRIBUTING.md`.

### `.gitignore` и артефакты Playwright

- Playwright по умолчанию пишет артефакты в `test-results/` (`outputDir` по умолчанию), HTML-отчёт — в `playwright-report/`, blob-отчёт — в `blob-report/`.
  - Источник: https://playwright.dev/docs/test-configuration#advanced-configuration, https://playwright.dev/docs/test-reporters#html-reporter, https://playwright.dev/docs/test-reporters#blob-reporter.
- В текущем `.gitignore` этих каталогов нет; их нужно добавить, чтобы результаты прогонов, скриншоты, трейсы и отчёты не попадали в git. Браузеры в `~/.cache/ms-playwright` вне репозитория и в `.gitignore` не нуждаются (а hermetic-режим `PLAYWRIGHT_BROWSERS_PATH=0` кладёт их внутрь уже игнорируемого `node_modules`).
  - Источник: `.gitignore`, https://playwright.dev/docs/browsers#managing-browser-binaries, https://playwright.dev/docs/browsers#hermetic-install.

## 5. Требования `jactionlint` 2.7.1 к CI-workflow

Проверено на установленном в проекте `jactionlint 2.7.1` (`mise exec -- jactionlint`), включая пробный YAML с `pnpm install --frozen-lockfile`, `pnpm exec playwright install --with-deps chromium`, `pnpm run test:e2e` и загрузкой отчёта.

- Workflow с шагом установки Chromium и `actions/upload-artifact` проходит `jactionlint` без замечаний, если выполнены правила default-профиля:
  - `permissions:` задан на уровне workflow или job (в `ci.yml` уже `permissions: contents: read`); иначе `missing-permissions`; лишние write-права дают `excessive-permissions`;
  - `concurrency:` с `group` и `cancel-in-progress` (`concurrency-limits`), уже есть в `ci.yml`;
  - `timeout-minutes` у job (`missing-timeout`), уже есть (`15`);
  - все `uses:` прибиты к полному 40-символьному commit SHA (`unpinned-uses`), с комментарием версии (комментарий проверяется правилом `missing-version-comment` в pedantic-профиле; в проекте уже используют комментарий `# vX.Y.Z`). Тег вместо SHA — ошибка default-профиля. Для `actions/upload-artifact` последний релиз на 2026-12-22 — v7.0.2 (commit `cf430e030ddbb5b0abf93d22962f4752f3646cd9`, runtime `node24`), но в workflow нужно указывать именно SHA, а не тег `@v5`/`@v7.0.2`.
    - Источник: `jactionlint --explain=unpinned-uses`, `--list-rules`; https://github.com/actions/upload-artifact/releases/tag/v7.0.2 и https://github.com/actions/upload-artifact/blob/v7.0.2/action.yml.
  - `adhoc-packages` (default, error) запрещает установку пакетов по имени в `run:` (`npm install`, `pnpm add`, `yarn add` и т. п.) вне lock-файла. Поэтому `@playwright/test` должен быть в `package.json`/catalog и `pnpm-lock.yaml`, а workflow не должен вызывать `pnpm add -D @playwright/test`; используйте `pnpm install --frozen-lockfile`.
    - Источник: `jactionlint --explain=adhoc-packages`.
  - `unlocked-install` (default, error) сообщает про `pnpm install --no-frozen-lockfile` и другие install без lock-файла (по документации jactionlint обычный `pnpm install` в CI не ругается, так как pnpm сам замораживает lock в CI, но в проекте принят явный `--frozen-lockfile`). Источник: `jactionlint --explain=unlocked-install`.
  - `unpinned-tools` в default-профиле проверяет только отдельные setup-actions без версии; в pedantic он дополнительно ругает `npx --yes`, `pnpm dlx` и т. п. `pnpm exec playwright ...` не является установкой пакета по имени и в проверенном workflow замечаний не дал. Для запуска локального бинарника используйте `pnpm exec playwright`, а не `pnpm dlx`/`npx --yes`. Источник: `jactionlint --explain=unpinned-tools` и `--explain=adhoc-packages`.
- Артефакты при падении:
  - отдельного правила jactionlint «обязательно загружать артефакт при падении» нет; `actions/upload-artifact` проверяется на общие требования (pin SHA, permissions, timeout и т. д.);
  - официальный пример Playwright CI использует `if: ${{ !cancelled() }}` и загружает `playwright-report/` с `retention-days: 30`; GitHub Actions рекомендует `!cancelled()` как замену `always()`, а `failure()` запускает шаг только при падении предыдущих шагов. Для загрузки отчёта только при падении допустим `if: ${{ failure() }}`, для отчёта и при падении, и при успехе — `if: ${{ !cancelled() }}`; jactionlint принимает оба варианта при корректном `${{ }}`.
  - Источник: https://playwright.dev/docs/ci#github-actions, https://docs.github.com/en/actions/reference/workflows-and-actions/expressions#status-check-functions, `jactionlint --explain=unpinned-uses` и проверка пробного workflow.
- В проекте задача `mise run jactionlint` перечисляет workflow-файлы явно (`mise.toml`). Если добавлять шаги в существующий `.github/workflows/ci.yml`, список менять не нужно; при создании нового workflow его нужно добавить в задачу `jactionlint`.
  - Источник: `mise.toml` (`[tasks.jactionlint]`).

## Итоговые выводы для решений

1. Брать `@playwright/test@1.66.1`; он совместим с Node.js 26.15, pnpm 12.29, TypeScript 7.0.2 и ESM (`"type": "module"`). Фиксировать в `catalog` и корневом `devDependencies`; `pnpm install` не скачивает браузеры — нужен явный `pnpm exec playwright install`.
2. Локально: `pnpm exec playwright install chromium` (на Linux при необходимости `--with-deps chromium` или `install-deps chromium`). В CI на `ubuntu-latest`: `pnpm install --frozen-lockfile` и `pnpm exec playwright install --with-deps chromium` (или `--only-shell` для headless-only). Кешировать браузеры Playwright не рекомендует; при необходимости кешировать `~/.cache/ms-playwright` по хешу версии Playwright/`pnpm-lock.yaml`.
3. `webServer` поддерживает массив серверов; readiness лучше задавать через `url` (`http://127.0.0.1:8080/health` для API и `http://localhost:5173/` для web), `port` устарел; `reuseExistingServer: !process.env.CI` — стандарт, но для свежих серверов локально нужно учитывать конфликт с `mise run dev` и жёсткие порты 8080/5173.
4. Playwright сам транспилирует TS через Babel, не проверяет типы и не использует установленный TypeScript 7.0.2 для запуска; `tsc --noEmit` нужно запускать отдельно и включить в него E2E-файлы (отдельный `e2e/tsconfig.json` + задача typecheck). Oxlint/Oxfmt уважают `.gitignore`, но стоит также добавить `test-results/`, `playwright-report/`, `blob-report/` в `ignorePatterns`; `testDir` нужно задать явно, чтобы Playwright не подхватил Vitest-тесты.
5. Для `jactionlint` 2.7.1 достаточно соблюсти уже принятые в `ci.yml` правила (permissions, concurrency, timeout, SHA-пины actions); шаг `pnpm exec playwright install --with-deps chromium` не требует ignore-комментариев, а `actions/upload-artifact` нужно пинить по полному SHA (например, v7.0.2 → `cf430e030ddbb5b0abf93d22962f4752f3646cd9`) и можно запускать с `if: ${{ !cancelled() }}` или `if: ${{ failure() }}`.
