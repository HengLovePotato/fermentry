# Contributing to Fermentry

Thanks for helping! Bug reports, ideas, docs fixes and code are all welcome. By taking part you agree
to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Ways to help

- **Report a bug** or **suggest a feature** with the
  [issue forms](https://github.com/HengLovePotato/fermentry/issues/new/choose).
- **Security problems:** please don't open an issue; see [SECURITY.md](SECURITY.md).
- **Code or docs:** open a pull request. For bigger changes, open an issue first so we can agree on
  the approach.

## Development setup

You need Node.js 22.17+ and PostgreSQL 16 (or Docker for the database).

```bash
git clone https://github.com/HengLovePotato/fermentry.git
cd fermentry
npm install
cp .env.example .env
docker compose up -d db            # or use your own PostgreSQL 16
createdb -h localhost -U fermentry fermentry_test   # password: fermentry
npm run db:migrate && npm run db:seed
npm run dev                         # http://localhost:5173
```

## Before you open a pull request

```bash
npm run lint
npm run format:check      # npm run format to fix
npm run typecheck
npm test                  # unit, component and integration tests
npm run build && npm run test:e2e   # when you changed pages or flows
```

- **Schema changes:** edit `src/lib/server/db/schema.ts`, run `npm run db:generate`, commit the new
  SQL migration, and update [docs/DATABASE.md](docs/DATABASE.md). PostgreSQL features Drizzle can't
  express go in a custom migration (`npx drizzle-kit generate --custom`).
- **API changes:** update `src/lib/server/openapi.ts`, run `npm run openapi:export`, and update
  [docs/API.md](docs/API.md). A unit test fails when routes and the OpenAPI document disagree.
- **Business rules** belong in `src/lib/domain` as pure functions with unit tests; services call
  them.
- **Decisions** that are hard to reverse get an [ADR](docs/adr/README.md).
- **Changelog:** add user-facing changes under "Unreleased" in [CHANGELOG.md](CHANGELOG.md).

## Commit messages

We use [Conventional Commits](https://www.conventionalcommits.org/):

```
feat(api): add a vessel availability endpoint
fix(web): keep form values when a recipe is picked
docs: explain racking in the how-to guide
```

Common types: `feat`, `fix`, `docs`, `test`, `refactor`, `build`, `ci`, `chore`. Scopes used here:
`domain`, `db`, `auth`, `api`, `web`, `e2e`, `adr`.

## Code style

Prettier and ESLint decide formatting and most style questions (tabs, single quotes, 100 columns).
Use Svelte 5 runes, keep route files thin, and write user-facing text in plain, friendly English.
