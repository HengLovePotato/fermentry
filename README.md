<p align="center">
  <img src="static/favicon.svg" width="72" height="72" alt="" />
</p>

<h1 align="center">Fermentry</h1>

<p align="center">
  <strong>A fermentation log for homebrewers and picklers: book batches into free vessels, follow a
  step schedule that moves with the batch, and log the readings that say when it's ready.</strong>
</p>

<p align="center">
  <a href="https://github.com/HengLovePotato/fermentry/actions/workflows/ci.yml"><img src="https://github.com/HengLovePotato/fermentry/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green.svg" alt="MIT licence" /></a>
  <img src="https://img.shields.io/badge/SvelteKit-3-ff3e00?logo=svelte&logoColor=white" alt="SvelteKit 3" />
  <img src="https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&logoColor=white" alt="TypeScript 6" />
  <img src="https://img.shields.io/badge/Drizzle-ORM-c5f74f" alt="Drizzle ORM" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169e1?logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
</p>

<p align="center">
  <img src="docs/screenshots/today.png" alt="The Today screen: steps due this week, fermenting batches with gravity progress, an overrun warning and vessel usage" width="880" />
</p>

## Why

Anyone with more than one batch going knows the juggling act: which bucket is free next weekend, when
to dry hop the IPA, whether the cider has finished or just slowed down, and what you learned from the
batch that went wrong. That usually lives in a notebook, a spreadsheet and your memory.

Fermentry puts it in one place and does the arithmetic:

- **Vessels never double-book.** Plan a batch into a carboy and Fermentry checks the dates against
  every other booking (in the service and with a PostgreSQL exclusion constraint). If it clashes you
  get the next date the vessel is free for as long as you need it, one click away.
- **The schedule follows the batch.** Recipe steps are day offsets ("day 5: dry hop"), so starting
  two days late moves every reminder.
- **Readings answer "is it done?"** ABV and attenuation, progress to the target gravity, "stable for
  two days: ready to package", pH targets for kraut and kombucha, and temperature alerts.
- **Late batches are honest.** A batch past its expected end still holds its vessel, shows up on
  Today, and blocks new bookings until you extend it or package it.

## Features

- **Today:** overdue, due-today and next-7-days steps across batches; fermenting batches with
  progress; upcoming brew days; overruns and blocked starts; vessels in use.
- **Vessels:** buckets, carboys, conicals, crocks, jars, kegs; a Gantt-style **vessel board**;
  free windows and history per vessel; archive instead of delete once used.
- **Recipes:** target OG/FG/pH, temperature range, default length and a step schedule (with prep
  days before the start, like a yeast starter on day −1).
- **Batches:** plan with capacity and headspace checks, move or extend bookings, and a lifecycle of
  planned → fermenting → conditioning → packaged → completed (or dumped, with a reason). Rack into
  another vessel on the way. Packaging beer, wine, cider or mead needs a gravity reading first.
- **Readings:** gravity, pH and temperature, entered in your own time zone; chart, ABV, attenuation,
  drop per day, rough days-to-target, readiness messages and out-of-range warnings.
- **Timeline** of every step a batch took, including where it was racked and why it was dumped.
- **REST API** with bearer tokens and an OpenAPI 3.1 document generated from the validation schemas.
- **Accessible, responsive UI** that works without JavaScript and has a bottom navigation on phones.

## Screenshots

| Batch page                                                                                                                                                                      | Vessel board                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| <img src="docs/screenshots/batch.png" alt="A fermenting IPA: next-step buttons, gravity progress and chart, readings table, step schedule, booking and timeline" width="440" /> | <img src="docs/screenshots/vessels.png" alt="The vessel board: bars for each batch per vessel, a late batch outlined, today's line, and vessel cards" width="440" />                              |
| **Booking conflict with a suggested date**                                                                                                                                      | **Recipe with a step schedule**                                                                                                                                                                   |
| <img src="docs/screenshots/conflict.png" alt="Plan-a-batch form refusing an overlapping booking and offering the next free date" width="440" />                                 | <img src="docs/screenshots/recipe.png" alt="West Coast IPA recipe: targets and a day-by-day step schedule" width="440" />                                                                         |
| **Ready to package**                                                                                                                                                            | **On a phone**                                                                                                                                                                                    |
| <img src="docs/screenshots/mead.png" alt="A conditioning mead whose gravity has held steady, with the Package form open" width="440" />                                         | <img src="docs/screenshots/mobile-today.png" alt="Today on a phone with bottom navigation" width="220" /> <img src="docs/screenshots/mobile-batch.png" alt="Batch page on a phone" width="220" /> |

## Tech stack

| Layer       | Choice                                                                                                                      |
| ----------- | --------------------------------------------------------------------------------------------------------------------------- |
| Framework   | [SvelteKit 3](https://svelte.dev/docs/kit) (Svelte 5 runes, adapter-node): pages, form actions and REST handlers in one app |
| Language    | TypeScript 6 (strict)                                                                                                       |
| Styling     | Tailwind CSS 4                                                                                                              |
| Database    | PostgreSQL 16 with CHECK, composite foreign-key and exclusion constraints                                                   |
| Data access | [Drizzle ORM](https://orm.drizzle.team/) with generated SQL migrations plus one custom migration                            |
| Validation  | Zod 4, shared by forms, the API and the OpenAPI document                                                                    |
| Auth        | scrypt password hashes, hashed sliding sessions (cookie or bearer)                                                          |
| Tests       | Vitest (unit, jsdom component, integration against PostgreSQL), Testing Library, Playwright                                 |
| Tooling     | ESLint, Prettier, svelte-check, GitHub Actions, Dependabot, Docker                                                          |

## Architecture

One SvelteKit process serves the web UI and the REST API; both call the same services, which apply
pure domain rules and talk to PostgreSQL through Drizzle. Routes adapt, services decide, the domain
computes. More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```mermaid
flowchart TB
    brewer["<b>Brewer</b><br/>[Person]"]
    client["<b>API client</b><br/>[Software system]"]

    subgraph boundary["Fermentry [system boundary]"]
        direction TB
        web["<b>Web application</b><br/>[SvelteKit 3 on Node 22, adapter-node]<br/>Server-rendered pages with form actions,<br/>progressive enhancement, and the<br/>REST API under /api/v1 in one process"]
        migrate["<b>Migrate &amp; seed job</b><br/>[Node + tsx, one-shot]<br/>Applies SQL migrations,<br/>resets demo accounts"]
        db[("<b>Database</b><br/>[PostgreSQL 16]<br/>Users, sessions, vessels, recipes,<br/>batches, tasks, readings, events.<br/>CHECK + exclusion constraints")]
    end

    brewer -- "HTML pages + forms<br/>[HTTPS, session cookie]" --> web
    client -- "JSON<br/>[HTTPS, bearer token]" --> web
    web -- "SQL via Drizzle ORM<br/>[TCP 5432, pg pool]" --> db
    migrate -- "DDL + seed rows<br/>[TCP 5432]" --> db

    classDef person fill:#3f5f2a,stroke:#2e4720,color:#ffffff
    classDef container fill:#b7791f,stroke:#8a5a14,color:#ffffff
    classDef store fill:#1d4ed8,stroke:#1e3a8a,color:#ffffff
    classDef external fill:#eeeeee,stroke:#999999,color:#222222
    class brewer person
    class client external
    class web,migrate container
    class db store
    style boundary fill:#fbf7ee,stroke:#b7791f,stroke-dasharray: 5 5
```

## Quick start

### With Docker

```bash
git clone https://github.com/HengLovePotato/fermentry.git
cd fermentry
docker compose up --build
```

Open <http://localhost:3000> and sign in with a demo account below. The `migrate` service applies the
migrations and resets the demo accounts on every start (set `SEED_DEMO: 'false'` to keep your data
and skip the demo).

### Local development

Requires Node.js 22.17+ and PostgreSQL 16.

```bash
git clone https://github.com/HengLovePotato/fermentry.git
cd fermentry
npm install
cp .env.example .env
docker compose up -d db      # or point DATABASE_URL at your own PostgreSQL 16
npm run db:migrate
npm run db:seed
npm run dev                  # http://localhost:5173
```

For the integration tests, create the test database once:
`createdb -h localhost -U fermentry fermentry_test` (password `fermentry`).

## Demo accounts

| Email                   | Password         | Who                                                                                           |
| ----------------------- | ---------------- | --------------------------------------------------------------------------------------------- |
| `demo@fermentry.app`    | `fermentry-demo` | Ana, a homebrewer in Kuala Lumpur: IPAs, meads, a cider, a late melomel and a dumped wild ale |
| `pickles@fermentry.app` | `fermentry-demo` | Sam, in London: kimchi, kombucha and sauerkraut tracked by pH                                 |

The seed dates everything relative to today, so the demo always looks current.

## Configuration

| Variable            | Default                                                        | Purpose                                                           |
| ------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------- |
| `DATABASE_URL`      | (required)                                                     | PostgreSQL connection string                                      |
| `TEST_DATABASE_URL` | `postgres://fermentry:fermentry@localhost:5432/fermentry_test` | Database the integration tests reset and use                      |
| `ORIGIN`            | (required in production)                                       | Public URL; adapter-node checks form posts against it             |
| `COOKIE_SECURE`     | `auto`                                                         | `auto` = secure cookies when `ORIGIN` is https; or `true`/`false` |
| `SESSION_TTL_DAYS`  | `30`                                                           | Session lifetime (sliding)                                        |
| `AUTH_RATE_LIMIT`   | `10`                                                           | Sign-in/sign-up attempts per IP per 15 minutes                    |
| `DATABASE_POOL_MAX` | `10`                                                           | Connection pool size                                              |
| `PORT`, `HOST`      | `3000`, `0.0.0.0`                                              | Where the built server listens                                    |
| `SEED_DEMO`         | `true` (Docker `migrate` service)                              | Reset the demo accounts when the stack starts                     |

## Scripts

| Script                     | What it does                                                     |
| -------------------------- | ---------------------------------------------------------------- |
| `npm run dev`              | Development server with hot reload                               |
| `npm run build`            | Production build into `build/`                                   |
| `npm start`                | Run the production build (`node build`, reads `.env` if present) |
| `npm run lint`             | ESLint                                                           |
| `npm run format`           | Prettier (write); `format:check` to verify                       |
| `npm run typecheck`        | `svelte-check` with TypeScript                                   |
| `npm test`                 | Unit, component and integration tests                            |
| `npm run test:unit`        | Unit and component tests only (no database)                      |
| `npm run test:integration` | API integration tests against PostgreSQL                         |
| `npm run test:e2e`         | Playwright journeys (desktop + mobile) against the built app     |
| `npm run db:migrate`       | Apply migrations (`-- --reset` to start over)                    |
| `npm run db:generate`      | Generate a migration after changing the schema                   |
| `npm run db:seed`          | Reset the demo accounts                                          |
| `npm run db:reset`         | Reset the database and seed it                                   |
| `npm run openapi:export`   | Write `docs/openapi.yaml`                                        |

## Project structure

```
fermentry/
├── src/
│   ├── hooks.server.ts         sessions, page guard, security headers
│   ├── lib/
│   │   ├── domain/             pure business rules: status, vessels, readings, schedule, dates
│   │   ├── server/
│   │   │   ├── services/       use cases: auth, vessels, recipes, batches, readings, tasks, dashboard
│   │   │   ├── db/             Drizzle schema, pool, migrator, demo seed
│   │   │   ├── validation.ts   Zod schemas
│   │   │   └── openapi.ts      OpenAPI 3.1 document
│   │   ├── components/         Svelte components (chart, vessel board, transition panel, …)
│   │   └── format.ts
│   └── routes/                 pages + form actions, and api/v1 REST handlers
├── drizzle/                    SQL migrations
├── scripts/                    migrate, seed, export-openapi
├── tests/
│   ├── unit/                   domain, formatting, OpenAPI drift
│   ├── component/              Svelte components in jsdom
│   └── integration/            REST API against PostgreSQL and a real SvelteKit server
├── e2e/                        Playwright journeys
├── docs/                       tutorial, how-to, API, database, architecture, ADRs, diagrams
├── Dockerfile                  runtime + tools (migrate/seed) targets
└── docker-compose.yml          db + migrate + web
```

## Testing

```bash
npm test                              # unit + component + integration
npm run build && npm run test:e2e     # end-to-end (needs a seeded database)
```

- **Unit** (`tests/unit`): the status machine and its guards, vessel bookings, conflicts, next free
  start and overruns, ABV/attenuation/stability/readiness, schedules, time zones, formatting, and an
  OpenAPI drift check.
- **Component** (`tests/component`): the readings chart, vessel board, step editor, transition panel,
  task list, reading form and badges.
- **Integration** (`tests/integration`): the REST API against PostgreSQL and a real SvelteKit server:
  auth, ownership (404 for other users' records), validation, booking conflicts with suggestions, six
  simultaneous bookings where exactly one wins, the full lifecycle with racking, readings, tasks,
  Today, and database constraints checked directly.
- **End-to-end** (`e2e/`): the demo account, a new brewer from sign-up to a finished batch (with a
  booking conflict on the way), and a phone layout, failing on any console error.

CI runs all of it on every push, plus lint, formatting, type checks, migration and OpenAPI drift
checks, and builds both Docker images. The Docker images could not be built in the environment this
release was prepared in (no access to Docker Hub there); everything else above was run and passes.

## Deployment

Build the `runtime` image (or run `npm run build && node build`) behind a TLS-terminating reverse
proxy, run migrations once per release with the `tools` image, set `ORIGIN` to your public
`https://` URL and `SEED_DEMO=false`. PostgreSQL needs the `btree_gist` extension available (it ships
with PostgreSQL; the migration creates it). Step by step:
[docs/HOW-TO.md](docs/HOW-TO.md#deploy-behind-a-reverse-proxy).

## Roadmap

- Imperial units, Plato and Brix
- Households and clubs sharing vessels
- Reminders by email or push for due steps
- Import readings from digital hydrometers (iSpindel, Tilt) through the API
- Bottle and keg inventory after packaging
- A `vessel_bookings` history table to keep every stint, not only the current one

## Contributing

Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md). Security issues: [SECURITY.md](SECURITY.md). Publishing this
repository to your own GitHub account: [PUSHING.md](PUSHING.md).

## License

[MIT](LICENSE)
