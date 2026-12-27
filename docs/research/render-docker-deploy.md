# Render: деплой Node.js-монорепозитория одним Docker-контейнером

Дата проверки: 2026-12-27. Источники — официальная документация Render (`render.com/docs`, включая `.md`-версии страниц) и официальные quickstart-страницы Render. Вторичные блоги не использовались.

## Краткий вывод для требований проекта

- **Тип сервиса:** для одного контейнера с Fastify API и собранным Vite/React нужен **Web Service** с рантаймом **Docker** (`Language: Docker` в Dashboard или `runtime: docker` в Blueprint). Один контейнер обслуживает и API, и статику фронтенда на одном публичном HTTP-порту.
- **Root `Dockerfile`:** файл `./Dockerfile` в корне репозитория — это путь по умолчанию для Docker-сервиса, но сам по себе он **не создаёт сервис и не выбирает Docker-рантайм автоматически**. В официальной документации не описано авто-определение `Dockerfile` или автоматический выбор Docker вместо Node: в Dashboard нужно создать Web Service и явно указать `Language: Docker`, либо описать сервис в `render.yaml` Blueprint с `runtime: docker`. Для Blueprint `render.yaml` — отдельный файл конфигурации, его можно положить в корень репо (по умолчанию) или указать другой путь.
- **Порт и host:** приложение **обязано** слушать `0.0.0.0` и порт из переменной `PORT` (по умолчанию `10000`). Fastify по умолчанию слушает `localhost` (`127.0.0.1`), и официальный quickstart Render прямо предупреждает, что для Render нужен `0.0.0.0`. Текущий дефолт проекта `HOST=127.0.0.1` и порт `8080` в контейнере нужно переопределить: либо слушать `process.env.PORT` (Render даст `10000`, если не переопределить), либо задать `PORT` в Render и слушать `0.0.0.0`.
- **Health check:** по умолчанию Render делает TCP-пробу открытого порта; можно включить HTTP-проверку `healthCheckPath` (например `/health`), которая должна вернуть `2xx`/`3xx` за 5 секунд. Это полезно и для бесплатного web service; официально health checks не исключены из Free. При неудачном новом деплое Render до 15 минут не переключает трафик и сохраняет старую версию; на работающем инстансе после 15 секунд ошибок снимает трафик, после 60 секунд перезапускает инстанс.
- **Free tier:** официальная страница «Deploy for Free» по состоянию на 2026-12-27 всё ещё предлагает **Free web services**: `0.1 CPU / 512 MB RAM`. Ограничения существенные: spin-down через 15 минут без входящего трафика, подъём около минуты, 750 Free instance hours на workspace в месяц, один инстанс без scaling, **нельзя подключить persistent disk**, возможны перезапуски в любой момент, ephemeral filesystem, нет shell/one-off jobs/edge caching. Документация прямо пишет, что Free web services не для production.
- **Данные в памяти:** при spin-down, перезапуске или redeploy Render поднимает новый инстанс/процесс; всё, что хранится в памяти процесса (и на локальной ФС), не сохраняется. Для файлов это прямо сказано в docs; потеря in-memory состояния следует из жизненного цикла инстанса (см. оговорку ниже).
- **Публичный URL:** каждый Web Service получает уникальный `https://<name>.onrender.com`; имя задаётся при создании и участвует в subdomain, URL показан на странице сервиса в Dashboard. В коде доступны `RENDER_EXTERNAL_URL` и `RENDER_EXTERNAL_HOSTNAME`. Можно подключить custom domain и отключить `onrender.com` через `renderSubdomainPolicy: disabled`.
- **Секреты:** значения переменных окружения лучше задавать в Dashboard (`Environment`) или в Blueprint с `sync: false` (Render запросит значение только при первичном создании Blueprint). В `render.yaml` нельзя коммитить секреты. Docker-сервис получает env-переменные и как build args, и как runtime env; для секретов на этапе сборки docs рекомендуют secret files / BuildKit secret mounts, а не `ARG`.
- **Monorepo и Docker:** для Docker-сервиса `rootDir` по умолчанию — корень репозитория; `dockerfilePath` по умолчанию `./Dockerfile`, `dockerContext` по умолчанию `rootDir`; оба пути считаются относительно `rootDir`. Важно: **Docker-сервисы не могут читать файлы репозитория вне своего `rootDir`**. Для сборки всего pnpm-monorepo в одном образе, вероятно, нужно оставить `rootDir` корнем репозитория и использовать корневой `Dockerfile`/`dockerContext`, а не `rootDir: apps/...`. Render поддерживает multi-stage builds, `.dockerignore` и кеширование слоёв.

## 1. Native runtime vs Docker, auto-detection, порт и host

### Native runtime или Docker

Render поддерживает native runtimes для JavaScript/TypeScript (Node.js и Bun), Python, Ruby, Go, Rust, Elixir. Для Node.js native runtime уже включает `node`, `npm`, `pnpm`, `typescript` и другие инструменты. Docker рекомендован, если проект уже использует Docker, нужны OS-пакеты вне native runtime или гарантированно воспроизводимая сборка. Для Docker-сервиса Render собирает образ из `Dockerfile` через BuildKit при каждом деплое.

> «To enable this, apply the following settings in the Render Dashboard during service creation: Set the Language field to Docker (even if your application uses a language listed in the dropdown)» — https://render.com/docs/docker
>
> «If your Dockerfile is *not* in your root directory, specify its path in the Dockerfile Path field» — https://render.com/docs/docker

В Blueprint `runtime` обязателен (кроме Key Value) и для сборки из `Dockerfile` используется `runtime: docker`. В CLI для `services create` можно указать `--runtime docker` (в таблице `your-first-deploy` сказано: `You can also use docker to build your app from a Dockerfile`).

**Auto-detection:** официальная документация описывает явный выбор рантайма пользователем (`Language`/`runtime`). Автоматическое определение Docker по наличию `Dockerfile` в корне репозитория в docs **не описано**. Единственное упоминаемое авто-определение, связанное с портом: «If you bind your HTTP server to a different port, Render is *usually* able to detect and use it» (https://render.com/docs/web-services), но это не заменяет явное указание порта и не относится к выбору рантайма.

### Ожидаемый порт и переменная `PORT`

- Для всех Render web services значение `PORT` по умолчанию — `10000`; его можно переопределить переменной окружения сервиса в Dashboard.
- «We recommend binding your HTTP server to the port defined by the `PORT` environment variable... The default value of `PORT` is `10000` for all Render web services. You can override this value by setting the environment variable for your service in the Render Dashboard.» — https://render.com/docs/web-services
- В списке default/optional environment variables `PORT` указан для всех рантаймов: «For web services, specify the port that your HTTP server binds to. The default port is `10000`.» — https://render.com/docs/environment-variables
- Для Docker отдельно сказано: Render не добавляет дополнительных env-переменных сверх общих (`All runtimes`), а заданные вами env-переменные доступны контейнеру в runtime как обычные environment variables. Значения env-переменных всегда строки.
- Зарезервированные порты Render: `18012`, `18013`, `19099`; их использовать нельзя (Free web services также не могут на них биндиться).

### `0.0.0.0` vs `127.0.0.1`

Docs однозначно требуют bind на `0.0.0.0`:

> «Your web service must bind to a port on host `0.0.0.0` to receive HTTP requests from the public internet. The default expected port is `10000`» — https://render.com/docs/web-services
>
> «Bind your HTTP server to `0.0.0.0` and the port specified by the `PORT` environment variable (defaults to `10000`). Render doesn't support IPv6 addresses.» — https://render.com/docs/troubleshooting-deploys

Для Fastify есть отдельное предупреждение в официальном quickstart:

> «Fastify's `.listen` method default binding uses `localhost` (`127.0.0.1`), whereas Render requires `0.0.0.0`.» — https://render.com/docs/deploy-node-fastify-app

Следствие для проекта: внутри контейнера приложение должно вызывать `listen({ host: '0.0.0.0', port: Number(process.env.PORT) || 8080 })` (или аналогично), а не использовать дефолтный `127.0.0.1`. Если приложение слушает `127.0.0.1`, Render не сможет принимать публичный HTTP-трафик. Если приложение игнорирует `PORT` и слушает, например, `8080`, Render может определить порт, но docs рекомендуют именно `PORT`; надёжнее слушать `PORT` и при необходимости задать `PORT=8080` в Render.

## 2. Root `Dockerfile`, Dashboard и `render.yaml` (Blueprint)

### Достаточно ли root `Dockerfile` для Dashboard

Для конфигурации сборки — да: `./Dockerfile` в корне репозитория является значением по умолчанию для Docker-сервиса, отдельный `Dockerfile Path` нужен только если файл лежит не в корне. Но для деплоя через Dashboard всё равно нужно:

1. Подключить Git-репозиторий и создать **Web Service** (`New > Web Service`).
2. Указать имя, регион, ветку, compute plan (например `Free`).
3. Явно выбрать `Language: Docker` (или `runtime: docker` в Blueprint/CLI).
4. При необходимости задать env-переменные, health check path, Docker Command и другие параметры в `Advanced`/Settings.

`Dockerfile` должен содержать `CMD` или `ENTRYPOINT`: иначе деплой может выглядеть зависшим (https://render.com/docs/troubleshooting-deploys, раздел «Missing Dockerfile `CMD` or `ENTRYPOINT`»). Render по умолчанию запускает `CMD` из Dockerfile; `Docker Command` (`dockerCommand`) позволяет переопределить команду запуска. Задать отдельную build command для Docker-сервиса нельзя.

### Blueprint (`render.yaml`) vs ручная настройка Dashboard

- **Dashboard вручную:** подходит, если не нужен IaC; сервис создаётся через форму, настройки хранятся в Render. Изменения потом можно делать в Dashboard/CLI/API.
- **Blueprint (`render.yaml`):** декларативная конфигурация сервисов/БД/env-групп в Git. По умолчанию Render ищет `render.yaml` в корне репозитория, но путь можно изменить (`Blueprint Path`). Создаётся через `New > Blueprint` в Dashboard (нужно выбрать репозиторий, имя Blueprint и ветку) или через CLI (`render blueprints create`). Каждый push в связанную ветку, меняющий Blueprint-файл, запускает применение изменений; авто-синхронизацию можно отключить.
- **Ветка Blueprint:** официальная документация **не требует**, чтобы `render.yaml` лежал именно в default branch. При создании Blueprint в Dashboard вы указываете ветку; CLI по умолчанию берёт текущую ветку, а при `--repo` — default branch репозитория. Для сервиса без явного `branch` Render использует ветку Blueprint, если сервис в том же репозитории, иначе default branch репозитория.
- **Приоритет конфигурации:** Blueprint — source of truth для описанных ресурсов; изменения в Dashboard, конфликтующие с Blueprint, перезаписываются при следующем sync. Если удалить определение ресурса из Blueprint, существующий ресурс не удаляется (кроме особых случаев вроде read replicas Postgres); ручное удаление ресурса, описанного в Blueprint, приведёт к его пересозданию при sync.
- **Существующие env-переменные:** Blueprint сохраняет существующие env-переменные, даже если они не перечислены в файле; значения из Blueprint могут их перезаписывать.

### Поля Blueprint для Docker Web Service

Источник: https://render.com/docs/blueprint-spec (разделы Service fields, Docker, Build, Setting environment variables).

```yaml
services:
  - type: web                  # web service (для static site: type: web, runtime: static)
    runtime: docker            # обязательно; сборка из Dockerfile
    name: call-calendar        # уникальное имя; участвует в onrender.com subdomain
    repo: https://github.com/<owner>/<repo>  # по умолчанию репо с render.yaml
    branch: main               # по умолчанию ветка Blueprint (если тот же repo) или default branch
    rootDir: .                 # по умолчанию корень репозитория
    dockerfilePath: ./Dockerfile  # по умолчанию ./Dockerfile, относительно rootDir
    dockerContext: .           # по умолчанию rootDir, относительно rootDir
    dockerCommand: ""          # опционально; по умолчанию CMD из Dockerfile
    healthCheckPath: /health   # опционально; HTTP health check path, начинается с /
    plan: free                 # обязательно указать free, иначе default 0.5c-512mb
    region: oregon             # oregon (default), ohio, virginia, frankfurt, singapore
    autoDeployTrigger: commit  # commit (default) | checksPass | off; заменяет deprecated autoDeploy
    envVars:
      - key: HOST
        value: 0.0.0.0
      # При необходимости, если приложение не читает PORT:
      # - key: PORT
      #   value: "8080"
      - key: SOME_SECRET
        sync: false            # значение запросится при первичном создании Blueprint
```

Ключевые детали полей:

- `type: web` — web service; `runtime: docker` — сборка из Dockerfile.
- `name` — уникальное имя; используется в Dashboard и в `onrender.com` subdomain.
- `repo` — URL Git-репозитория; если опущен, берётся репозиторий с Blueprint.
- `branch` — ветка деплоя; если опущена, используется ветка Blueprint для того же репо или default branch репозитория для другого репо.
- `plan` — `free` или `0.5c-512mb`, `1c-2g` и т.д.; **по умолчанию для нового web service используется `0.5c-512mb`**, поэтому для бесплатного сервиса `plan: free` нужно указать явно. Планы нельзя менять у Postgres/Key Value/дисков без простоя; для обычного web service смена плана — zero-downtime redeploy. `free` = `0.1 CPU / 512 MB RAM`.
- `region` — `oregon` по умолчанию, также `ohio`, `virginia`, `frankfurt`, `singapore`; после создания регион изменить нельзя.
- `autoDeployTrigger` — `commit` (эквивалент deprecated `autoDeploy: true`), `checksPass` или `off` (эквивалент `autoDeploy: false`). Если указать оба поля, приоритет у `autoDeployTrigger`. По умолчанию `commit`. Для prebuilt image не действует.
- `healthCheckPath` — только для web services, путь начинается с `/`.
- `maxShutdownDelaySeconds` — 1..300, по умолчанию 30, задаёт ожидание graceful shutdown после `SIGTERM`.
- `renderSubdomainPolicy` — `enabled` (по умолчанию) или `disabled` (требует хотя бы один custom domain; запросы к `onrender.com` получают 404).
- `domains` — список custom domains.
- `buildFilter` — `paths` / `ignoredPaths` для авто-деплоя; пути всегда относительно корня репозитория, даже при заданном `rootDir`.
- `previews` — `generation: manual | automatic`, `plan`, `numInstances` для PR previews.
- `dockerfilePath` — относительно `rootDir`, по умолчанию `./Dockerfile`.
- `dockerContext` — относительно `rootDir`, по умолчанию `rootDir`.
- `dockerCommand` — переопределяет `CMD` Dockerfile.
- `registryCredential` — если Dockerfile тянет приватные образы.

## 3. Health checks

Источник: https://render.com/docs/health-checks.

- Render отправляет health checks каждые несколько секунд каждому running web service (и private service).
- **По умолчанию** — TCP socket probe к одному из открытых портов сервиса; для web service это обычно публичный HTTP-порт (`10000`). Успех — TCP-соединение принято за 5 секунд.
- **HTTP health checks (только web services):** HTTP `GET` на указанный `healthCheckPath` (начинается с `/`, задаётся в Dashboard Settings > Health Checks или в Blueprint `healthCheckPath`). Успех — ответ со статусом `2xx` или `3xx` **в течение 5 секунд**; `4xx`/`5xx` или таймаут — ошибка.
- `Host` header для HTTP health check: один из verified custom domains, если они есть; иначе `onrender.com` subdomain сервиса.
- **Новый деплой:** трафик не идёт на новые инстансы, пока **все** новые инстансы одновременно не пройдут health checks. Если это не произошло за **15 минут**, деплой отменяется, и трафик продолжает идти на старые инстансы (с уведомлением).
- **Работающий сервис:** после 15 секунд подряд неудачных проверок Render временно перестаёт направлять трафик на инстанс; после 60 секунд подряд неудач — автоматически перезапускает инстанс.
- **Free:** health checks не указаны среди исключений Free; правила применяются к web services в целом. Отдельной «бесплатной» политики health checks в docs нет. При spin-down у Free сервиса просто нет running инстанса; подъём инициируется входящим запросом.

## 4. Free tier: лимиты, spin-down, холодный старт, перезапуски и данные

Источники: https://render.com/docs/free, https://render.com/docs/compute-plans, https://render.com/docs/faq, https://render.com/docs/deploys, https://render.com/docs/disks, https://render.com/docs/build-pipeline.

### Доступность и ресурсы

- На 2026-12-27 официальная страница «Deploy for Free» описывает **Free web services** как доступный бесплатный тип сервиса (наряду с Free Postgres, Free Key Value и бесплатными static sites).
- Compute plan `free`: **0.1 CPU / 512 MB RAM** — https://render.com/docs/compute-plans.
- Free web services доступны только на одном инстансе; scaling недоступен (`Max Instance Count: 1 (scaling unavailable)` — https://render.com/docs/scaling).
- Free web services **не поддерживают**: persistent disks, scaling beyond a single instance, edge caching, one-off jobs, shell access (SSH/Dashboard), входящий private network traffic (исходящий в тот же регион — можно), привязку к зарезервированным портам `18012`, `18013`, `19099`, исходящий трафик на порты `25`, `465`, `587`.
- Поддерживаются: custom domains, managed TLS, service previews, log streams, rollbacks.
- Workspace plan (Hobby/Pro) не снимает ограничения Free instance: «Upgrading your workspace plan does *not* remove limitations on Free instances.»

### Spin-down и холодный старт

- Free web service **spin down** после **15 минут без входящего трафика** (HTTP-запросы и WebSocket-сообщения от существующих соединений).
- Первый следующий HTTP-запрос или новое WebSocket-соединение запускает **spin-up**, который занимает **около одной минуты**. Браузерам Render показывает loading page.
- Пока сервис spun down, запросы к `/robots.txt` автоматически получают `User-agent: *` / `Disallow: /` и не будят сервис.
- При spin-down локальные изменения файловой системы теряются.

### Лимиты использования

- **750 Free instance hours** на workspace в календарный месяц. Работающий Free web service расходует часы; spun-down не расходует. При исчерпании Render приостанавливает все Free web services до начала следующего месяца; остаток не переносится.
- Free web services учитываются в месячных лимитах **outbound bandwidth** и **build pipeline minutes** (у Hobby workspace — 500 pipeline minutes/мес). При исчерпании без платёжного метода: outbound bandwidth приостанавливает Free services до конца месяца, pipeline minutes отключает новые сборки до конца месяца (сервисы продолжают работать на последнем артефакте).
- Render может приостановить Free web service при «uncommonly high volume of traffic» исходящего трафика в публичный интернет (например, внешние API/БД/object storage); восстановление — переход на платный план.
- Render может перезапустить Free web service в любой момент.

### Редеплой, перезапуск, файловая система и память

- У всех Render сервисов по умолчанию **ephemeral filesystem**: изменения локальных файлов (загрузки, SQLite и т.п.) теряются при каждом **redeploy, restart или spin-down**. Free web services не могут подключить persistent disk; платные — могут.
- **Restart** на Render — это специальная форма manual deploy: создаётся совершенно новый инстанс, трафик переключается zero-downtime; новый инстанс использует тот же commit и конфигурацию, что и работающий в момент restart (изменения env-переменных без redeploy при restart не подхватываются).
- **Redeploy** запускает новую сборку/новый инстанс; при успешном прохождении health checks трафик переключается на новый инстанс, старый получает `SIGTERM` через 60 секунд и `SIGKILL` после shutdown delay (по умолчанию 30 секунд).
- **Данные в оперативной памяти:** документация Render явно говорит о потере локальных файлов, но не формулирует отдельно «RAM очищается». Поскольку при spin-down, restart и redeploy процесс/инстанс заменяется или останавливается, in-memory состояние (например, Map/массив в Fastify-процессе) не переживает эти события. Это логическое следствие жизненного цикла инстанса, а не отдельная дословная цитата docs.
- Для долговременного хранения при необходимости: Render Postgres или Render Key Value (платные/бесплатные с ограничениями), либо persistent disk на платном плане. Важно: **Free Postgres истекает через 30 дней** после создания, а Free Key Value хранит данные только в памяти и теряет их при рестарте.

## 5. Публичный URL (`onrender.com`)

Источники: https://render.com/docs/web-services, https://render.com/docs/your-first-deploy, https://render.com/docs/environment-variables, https://render.com/docs/custom-domains, https://render.com/docs/blueprint-spec.

- «Every Render web service gets a unique `onrender.com` subdomain, and you can add your own custom domains» — https://render.com/docs/web-services.
- В поле `Name` при создании: «Your service's `onrender.com` subdomain also incorporates this name» (https://render.com/docs/web-services); в CLI `--name` также «appears in the Dashboard and your `onrender.com` URL» (https://render.com/docs/your-first-deploy).
- URL отображается на странице сервиса в Render Dashboard: «Every Render web service and static site receives a unique `onrender.com` URL. You can find this URL on your service's page in the Render Dashboard» (https://render.com/docs/your-first-deploy).
- В runtime Render автоматически задаёт:
  - `RENDER_EXTERNAL_HOSTNAME` — `onrender.com` hostname (например `myapp.onrender.com`);
  - `RENDER_EXTERNAL_URL` — полный URL (например `https://myapp.onrender.com`);
  - для web service/static site; для других типов пусто.
- HTTPS: Render’s load balancer терминирует SSL; HTTP-запросы сначала редиректятся на HTTPS.
- Custom domain подключается в Settings > Custom Domains; `onrender.com` subdomain сохраняется, но его можно отключить через `renderSubdomainPolicy: disabled` (требует хотя бы один custom domain; запросы к `onrender.com` получают 404).
- **Переименование сервиса:** CLI `render services update <service> --name ...` поддерживает переименование сервиса, но официальная документация **не уточняет**, изменится ли при этом существующий `onrender.com` subdomain или он останется прежним. Для стабильного URL надёжнее заранее выбрать имя или использовать custom domain. Это пробел в документации, а не подтверждённое поведение.
- **Использование URL в документации/конфиге проекта:** официальных указаний Render о том, как фиксировать `onrender.com` URL в README/документации или конфигах, не найдено. Документация предоставляет для runtime-обнаружения URL переменные `RENDER_EXTERNAL_URL`/`RENDER_EXTERNAL_HOSTNAME` и поддерживает custom domains; примеры Render используют URL вида `https://webdis-wxyz.onrender.com` в curl-командах. Это не правило, а примеры.

## 6. Docker в monorepo, Node/pnpm, multi-stage, root/non-root

Источники: https://render.com/docs/monorepo-support, https://render.com/docs/docker, https://render.com/docs/blueprint-spec, https://render.com/docs/native-runtimes, https://render.com/docs/language-support, https://render.com/docs/build-pipeline, https://render.com/docs/docker-secrets.

### Root directory, Dockerfile path и build context в monorepo

- По умолчанию `rootDir` — корень репозитория. Все команды и пути (build command, start command, pre-deploy, publish directory, **Dockerfile path**, **Docker build context directory**) считаются относительно `rootDir`.
- Для Docker: `dockerfilePath` по умолчанию `./Dockerfile` относительно `rootDir`; `dockerContext` по умолчанию `rootDir` и также задаётся относительно `rootDir`.
- **Важное ограничение:** «Docker-based services can't access files in your repo outside their root directory.» (https://render.com/docs/monorepo-support). То есть если для pnpm-monorepo задать `rootDir: apps/api`, Docker-сборка не увидит корневые `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `packages/*` и т.п. Для сборки всего monorepo в один образ нужно либо не задавать `rootDir` (оставить корень репозитория) и использовать корневой `Dockerfile`/`dockerContext`, либо очень аккуратно настроить `dockerContext`/`dockerfilePath`, но всё равно в пределах `rootDir`.
- Native runtime, в отличие от Docker, может читать файлы вне `rootDir`, но изменения вне `rootDir` не триггерят auto-deploy без `buildFilter`; build filters всегда относительны корня репозитория.
- Docker-сервисы поддерживают `buildFilter` для ограничения auto-deploy по изменённым путям; изменения в Blueprint-файле обрабатываются всегда.

### Node/pnpm

- Native runtimes для Node.js включают `node`, `npm`, `pnpm`, `typescript` и др.; Node.js по умолчанию — `26.15.1` (можно задать `NODE_VERSION` или `.node-version`). Но это относится к native runtime; в Docker версия Node/pnpm определяется вашим базовым образом и Dockerfile.
- Для Docker-сервисов Render не задаёт отдельную build command; сборка идёт по Dockerfile. Build pipeline выполняется на отдельном compute: Starter tier — 2 CPU / 8 GB RAM (Hobby всегда Starter, 500 минут/мес), Performance — 16 CPU / 64 GB RAM (только Pro+). Ограничения сборки: таймаут build command 120 минут, pre-deploy 30 минут, диск 16 GB, одновременно у сервиса может идти только одна сборка; новая сборка отменяет предыдущую.
- При Docker-сборке Render поддерживает параллелизованные **multi-stage builds**, учитывает `.dockerignore`, кеширует промежуточные слои. Для публичных базовых образов есть кеш; mutable-теги вроде `latest` могут дать устаревший кешированный образ — docs советуют immutable-тег или credential.
- Отдельного официального рецепта «pnpm monorepo Docker на Render» в docs нет; общие правила — Dockerfile в корне/контексте, multi-stage, `.dockerignore`, корректный `rootDir`/`dockerContext`.

### Запуск от root и non-root

- Официальная документация Render **не утверждает явно**, что Docker-сборка или контейнер по умолчанию запускаются от `root`; стандартное поведение Docker — `root`, если в Dockerfile не задан `USER`, но это не задокументировано Render как отдельное правило.
- В docs есть практические указания, связанные с non-root:
  - BuildKit secret mounts по умолчанию доступны только `root`: «If the instruction runs as a non-root `USER`, add `uid=` with the ID of that user (for example, `uid=1000`). By default, only `root` can read a secret mount.» — https://render.com/docs/docker-secrets.
  - Runtime secret files в Docker доступны в `/etc/secrets/<filename>`; при `Permission denied` docs советуют добавить пользователя приложения в группу `1000` (`RUN usermod -a -G 1000 your-app-user`).
- Общей рекомендации «обязательно запускать контейнер non-root» в изученных страницах Render нет; это caveat. Если использовать non-root `USER`, нужно учесть `uid` для build secrets и группу `1000` для runtime secret files.

## 7. Deploy Hooks, Render API и CLI

### Deploy Hooks

Источник: https://render.com/docs/deploy-hooks.

- У каждого сервиса есть секретный deploy hook URL: Dashboard → Settings → Deploy → Deploy Hook. Его можно регенерировать.
- Триггер: `GET` или `POST` на этот URL без специальных заголовков.
- Ответы: `200 OK` — деплой запущен, тело JSON с `deploy.id`; `202 Accepted` — уже идёт другой деплой и новый стартует после него (политика Wait); `400`, `401`, `404`, `405`, `409` — ошибки (неверный параметр/ключ/сервис/метод/сервис приостановлен).
- Можно добавить `?ref=<commit SHA>` (полный или короткий SHA), чтобы задеплоить конкретный коммит; это отключает auto-deploys для сервиса (как и Dashboard-деплой конкретного коммита; CLI/API этого не делают).
- Для image-backed сервисов можно передать `imgURL=...` с тегом/дайджестом.

### Render API

Источник: https://render.com/docs/api.

- Публичный REST API: `https://api.render.com/v1`, авторизация `Authorization: Bearer {API_KEY}`; API key создаётся в Account Settings, показывается один раз, его нельзя коммитить/публиковать.
- Есть endpoints для управления сервисами, деплоями, env groups, Blueprints, custom domains и т.д.; OpenAPI 3.0 spec: `https://api-docs.render.com/openapi/render-public-api-1.json`.
- Для деплоя используется endpoint Trigger Deploy (`POST`), для обновления сервиса — Update service. `autoDeploy` в API принимает `no`/значение; при деплое конкретного коммита через API auto-deploy не отключается автоматически.

### Render CLI

Источники: https://render.com/docs/cli, https://render.com/docs/cli-reference.

- Установка через Homebrew/WinGet/curl/бинарник; вход `render login` или API key в `RENDER_API_KEY`.
- Команды: `render deploys create [serviceID]` (флаги `--wait`, `--commit`, `--clear-cache`, `--image`), `render deploys list`, `render logs --resources <serviceID> --tail`, `render services create/update`, `render blueprints validate ./render.yaml`, `render blueprints create/plan/approve`.
- Non-interactive режим: `RENDER_API_KEY`, `-o json|yaml|text`, `--confirm`; есть пример GitHub Actions workflow с `render deploys create ... --output json --confirm`.
- `render services create` поддерживает `--runtime`, `--root-directory`, `--plan`, `--repo`, `--branch`, `--env-var`, `--health-check-path` и др.; `services update` умеет `--name`, `--runtime`, `--plan`, `--root-directory` и т.д.

## 8. Секреты и переменные окружения в Render и Blueprint

Источники: https://render.com/docs/configure-environment-variables, https://render.com/docs/environment-variables, https://render.com/docs/blueprint-spec, https://render.com/docs/docker, https://render.com/docs/docker-secrets.

### Dashboard и общие правила

- Env-переменные задаются в Dashboard → сервис → Environment → Environment Variables; можно импортировать `.env` (valid `.env` syntax) или добавить вручную. Значения всегда строки.
- Env-переменные доступны **и на build time, и в runtime** (если не указано иное; например, некоторые дефолтные переменные только runtime).
- При сохранении в Dashboard есть варианты: `Save, rebuild, and deploy`, `Save and deploy`, `Save only`.
- **Secret files** — plaintext-файлы, доступные в runtime по `/etc/secrets/<filename>`; суммарный размер secret files на сервис/env group — не более 1 MB. Для Docker-сервиса secret files также доступны в `/etc/secrets/<filename>`; для non-Docker — ещё и в корне сервиса.
- **Environment groups** позволяют шарить env-переменные и secret files между сервисами; при коллизии переменных в разных группах приоритет не гарантируется, но переменная, заданная в самом сервисе, всегда имеет приоритет над группами.

### Docker и секреты

- Render автоматически транслирует env-переменные сервиса в Docker build args (доступны через `ARG` в Dockerfile) и одновременно передаёт их в runtime как обычные environment variables.
- Предупреждение docs: «In your Dockerfile, do not reference any build arguments that contain sensitive values (such as passwords or API keys). Otherwise, those sensitive values might be included in your generated image» — https://render.com/docs/docker.
- Для build-time секретов рекомендуются **secret files** через BuildKit secret mounts: `RUN --mount=type=secret,id=SECRET_ID,dst=/etc/secrets/FILENAME,required=true ...`; секрет доступен только на время выполнения инструкции и не попадает в образ. Secret ID — имя файла с заменой символов, кроме букв/цифр/`_`/`-`, на `_` (например `.env` → `_env`).
- Render копирует secret files в корень Docker build context; чтобы они не попали в образ при `COPY . .`, их нужно добавить в `.dockerignore` (secret mounts при этом продолжают работать).
- Для non-root `USER` в build secret mount нужен `uid=...`; для runtime secret files — группа `1000`.

### Blueprint `envVars` и `sync: false`

В `render.yaml` поддерживаются варианты:

```yaml
envVars:
  - key: API_BASE_URL
    value: https://api.example.com
  - key: APP_SECRET
    generateValue: true          # случайный base64 256-bit
  - key: ANTHROPIC_API_KEY
    sync: false                  # запросить значение при первичном создании Blueprint
  - key: DATABASE_URL
    fromDatabase:
      name: mydatabase
      property: connectionString
  - key: MINIO_PASSWORD
    fromService:
      name: minio
      type: pserv
      envVarKey: MINIO_ROOT_PASSWORD
  - fromGroup: my-env-group
```

- «Don't commit the values of secret credentials to your `render.yaml` file!» — для секретов используется `sync: false`.
- `sync: false`: Render запрашивает значение **только при первичном создании Blueprint**; при обновлении существующего Blueprint такие переменные игнорируются — новые секреты нужно добавлять вручную в сервис. `sync: false` не поддерживается в preview environments и в environment groups.
- `generateValue: true` создаёт случайное base64-значение 256-bit, если переменной ещё нет.
- Render **не поддерживает** variable interpolation в Blueprint-файлах.
- При генерации `render.yaml` из существующих сервисов (Dashboard → Generate Blueprint) значения env-переменных не включаются: все переменные получают `sync: false`.
- `fromDatabase`/`fromService`/`fromGroup` позволяют ссылаться на свойства других ресурсов; ссылки обновляются при Blueprint sync, а не мгновенно при изменении свойства.

## Оговорки и пробелы в официальной документации

1. **Auto-detection Dockerfile/runtime:** не найдено подтверждения, что Render автоматически выбирает Docker при наличии root `Dockerfile`. Docs описывают явный выбор `Language: Docker` / `runtime: docker`; наличие root Dockerfile лишь делает ненужным указание `Dockerfile Path`.
2. **Root Dockerfile без сервиса:** файл в репозитории не создаёт Web Service сам по себе — нужен Dashboard-сервис или Blueprint/CLI/API.
3. **RUN as root:** официально не задокументировано, от какого пользователя Render запускает Docker build/run по умолчанию; стандартное поведение Docker — root без `USER`. Есть только указания про `uid` для secret mounts и группу `1000` для runtime secret files.
4. **Потеря in-memory данных:** явно в docs сказано про ephemeral filesystem; потеря RAM при spin-down/restart/redeploy — обоснованный вывод из замены/остановки процесса, а не отдельная цитата.
5. **Переименование сервиса и subdomain:** CLI поддерживает `--name`, но влияние переименования на существующий `onrender.com` subdomain в docs не описано.
6. **Использование URL в документации/конфиге:** официальных рекомендаций Render по фиксации `onrender.com` URL в README/конфигах не найдено; есть runtime env-переменные и custom domains.
7. **Free tier:** актуальность проверена по живой странице https://render.com/docs/free на 2026-12-27; условия и лимиты могут измениться. Free tier прямо помечен как не предназначенный для production.

## Источники

Все страницы проверены 2026-12-27; для многих страниц использовались официальные Markdown-версии (`*.md`), доступные с тех же URL.

- [Docker on Render](https://render.com/docs/docker)
- [Using Secrets with Docker](https://render.com/docs/docker-secrets)
- [Web Services](https://render.com/docs/web-services)
- [Deploy a Node Fastify App](https://render.com/docs/deploy-node-fastify-app)
- [Deploying on Render](https://render.com/docs/deploys)
- [Health Checks](https://render.com/docs/health-checks)
- [Deploy for Free](https://render.com/docs/free)
- [Render Compute Plans](https://render.com/docs/compute-plans)
- [Render Blueprints (IaC)](https://render.com/docs/infrastructure-as-code)
- [Blueprint YAML Reference](https://render.com/docs/blueprint-spec)
- [Monorepo Support](https://render.com/docs/monorepo-support)
- [Build Pipeline](https://render.com/docs/build-pipeline)
- [Native Runtimes](https://render.com/docs/native-runtimes)
- [Supported Languages](https://render.com/docs/language-support)
- [Default Environment Variables](https://render.com/docs/environment-variables)
- [Environment Variables and Secrets](https://render.com/docs/configure-environment-variables)
- [Deploy Hooks](https://render.com/docs/deploy-hooks)
- [The Render API](https://render.com/docs/api)
- [The Render CLI](https://render.com/docs/cli)
- [Render CLI Reference](https://render.com/docs/cli-reference)
- [Custom Domains on Render](https://render.com/docs/custom-domains)
- [Regions](https://render.com/docs/regions)
- [Best Practices for Maximizing Uptime](https://render.com/docs/uptime-best-practices)
- [Troubleshooting Your Deploy](https://render.com/docs/troubleshooting-deploys)
- [Services and Service Types](https://render.com/docs/service-types)
- [Platform Features by Plan](https://render.com/docs/platform-features-by-plan)
- [Persistent Disks](https://render.com/docs/disks)
- [Render FAQ](https://render.com/docs/faq)
- [Your First Render Deploy](https://render.com/docs/your-first-deploy)
- [Render Docs Index (llms.txt)](https://render.com/llms.txt)
