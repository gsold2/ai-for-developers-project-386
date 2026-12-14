# Contributing

## TypeScript

В проекте зафиксированы две версии TypeScript:

- `apps/api` и `apps/web` используют **TypeScript 7.0.2** (именованный catalog `typescript-7` в `pnpm-workspace.yaml`);
- корневой пакет, `@call-calendar/sdk` и генератор `@hey-api/openapi-ts` используют **TypeScript 6.0.3** (основной catalog `typescript:`).

Такое разделение выбрано после проверки TypeScript 7.0.2: `tsc --noEmit`, сборка и тесты в приложениях проходят на TS 7, а генерация SDK воспроизводимо работает с TS 6 в пакете SDK.

Для type-aware линтинга установлен `oxlint-tsgolint` 7.0.2009, а задачи `mise run lint`, `mise run check` и pre-commit-шаг `oxlint` запускают `oxlint --type-aware --deny-warnings`.

Проверка версий TypeScript по пакетам:

```bash
pnpm --filter @call-calendar/api exec tsc --version
pnpm --filter @call-calendar/web exec tsc --version
pnpm --filter @call-calendar/sdk exec tsc --version
```
