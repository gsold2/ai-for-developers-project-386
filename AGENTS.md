# AGENTS

Краткие правила для агентов. Стек, команды, проверки, generated-файлы, устройство проекта и правила коммитов — в [CONTRIBUTING.md](CONTRIBUTING.md); продуктовые требования — в [README.md](README.md); детальные правила реализации — в [docs/spec.md](docs/spec.md).

## Правила

- Перед завершением изменения обязательно запустите `mise run check`; состав проверки и остальные команды — в [CONTRIBUTING.md](CONTRIBUTING.md#проверки).
- Не редактируйте вручную `packages/contract/openapi.yaml` и `packages/sdk/src`: меняйте исходники контракта/SDK и запускайте `mise run generate`.
- Не дублируйте вручную типы сущностей, запросов, ответов и ошибок контракта в `apps/api`: импортируйте их как типы из `@call-calendar/sdk`.
- Не отключайте lint-правила ради прохождения проверок. Inline `jactionlint ignore`-комментарии в workflow не используются; согласованное исключение — `dangerous-triggers` для `.github/workflows/opencode.yml` в `.github/jactionlint.yaml` (ограничено сроком действия), новые исключения допустимы только по согласованию.
- Worktree создавайте вне `node_modules` в разрешённой директории `/tmp/opencode/worktrees/<ticket>` и запускайте проверки прямо в worktree без копирования.

Правила коммитов — в [CONTRIBUTING.md](CONTRIBUTING.md#коммиты).

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues (`gsold2/ai-for-developers-project-386`). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role triage vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout. See `docs/agents/domain.md`.
