## What and why

<!-- What does this change, and why? Link the issue it closes, e.g. "Closes #12". -->

## How it was tested

<!-- Which tests did you add or run? For UI changes, add a screenshot. -->

## Checklist

- [ ] The PR title follows [Conventional Commits](https://www.conventionalcommits.org/) (e.g. `feat(api): ...`)
- [ ] `npm run lint`, `npm run format:check` and `npm run typecheck` pass
- [ ] `npm test` passes (unit, component and integration)
- [ ] Schema changes come with a migration (`npm run db:generate`) and docs/DATABASE.md is updated
- [ ] API changes are reflected in `src/lib/server/openapi.ts` and `npm run openapi:export` was run
- [ ] User-facing changes are noted under "Unreleased" in CHANGELOG.md
