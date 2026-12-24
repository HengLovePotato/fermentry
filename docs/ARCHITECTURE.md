# Architecture

This document explains how Fermentry is built and why. It follows the [C4 model](https://c4model.com/)
from the outside in, then covers the key flows, cross-cutting concerns, deployment and known
limitations. Decisions are recorded in [adr/](adr/README.md).

## Goals and constraints

- **Plan without double-booking.** A vessel holds one batch at a time, also under concurrent
  requests, and a failed booking says what is in the way and when the vessel is free.
- **A schedule that follows the batch.** Steps are day offsets from the start, so starting early or
  late moves every due date.
- **Readings that answer "is it done?"** ABV, attenuation, progress to target, stable-gravity and pH
  checks, temperature alerts.
- **One deployable.** Web UI and REST API in one SvelteKit process over one PostgreSQL database
  ([ADR 0001](adr/0001-sveltekit-full-stack-with-rest-api.md)).
- **Works without JavaScript**, enhanced with it.
- **Days in the brewer's time zone.** "Today", due dates and wall-clock reading times use the user's
  IANA zone.

## System context (C4 level 1)

```mermaid
flowchart TB
    brewer["<b>Brewer</b><br/>[Person]<br/>Homebrewer or home fermenter:<br/>beer, wine, cider, mead,<br/>kombucha, kimchi, kraut"]
    client["<b>API client</b><br/>[Software system]<br/>Scripts, a hydrometer bridge<br/>or another app using the REST API"]
    fermentry["<b>Fermentry</b><br/>[Software system]<br/>Plans batches into vessels, schedules steps,<br/>tracks readings and tells you when it's ready"]

    brewer -- "Uses in a browser<br/>[HTTPS]" --> fermentry
    client -- "Reads and writes JSON<br/>[HTTPS, bearer token]" --> fermentry

    classDef person fill:#3f5f2a,stroke:#2e4720,color:#ffffff
    classDef system fill:#b7791f,stroke:#8a5a14,color:#ffffff
    classDef external fill:#eeeeee,stroke:#999999,color:#222222
    class brewer person
    class fermentry system
    class client external
```

<sub>Source: [diagrams/c4-context.mmd](diagrams/c4-context.mmd) · rendered: [diagrams/c4-context.svg](diagrams/c4-context.svg)</sub>

Brewers use the web UI. Anything else (scripts, a hydrometer bridge, another app) can use the REST
API with a bearer token. Fermentry sends no email and calls no external services.

## Containers (C4 level 2)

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

<sub>Source: [diagrams/c4-container.mmd](diagrams/c4-container.mmd) · rendered: [diagrams/c4-container.svg](diagrams/c4-container.svg)</sub>

| Container       | Technology                           | Responsibility                                                          |
| --------------- | ------------------------------------ | ----------------------------------------------------------------------- |
| Web application | SvelteKit 3 on Node 22, adapter-node | Server-rendered pages with form actions, REST API at `/api/v1`, auth    |
| Migrate job     | Node 22 + tsx (one-shot)             | Applies SQL migrations, optionally resets the demo accounts             |
| Database        | PostgreSQL 16                        | All data; CHECK, foreign-key and exclusion constraints guard invariants |

## Components (C4 level 3)

```mermaid
flowchart TB
    subgraph web["Web application [SvelteKit]"]
        direction TB
        hooks["<b>hooks.server.ts</b><br/>Session from cookie or bearer,<br/>sliding expiry, page guard,<br/>security headers"]
        pages["<b>Page routes</b><br/>+page.server.ts loads & form actions<br/>(today, batches, vessels, recipes, settings)"]
        api["<b>REST route handlers</b><br/>/api/v1/** +server.ts<br/>api() wrapper → JSON errors"]
        validation["<b>validation.ts</b><br/>Zod schemas shared by<br/>forms, API and OpenAPI"]
        services["<b>Services</b><br/>auth · vessels · recipes · batches<br/>readings · tasks · dashboard · common"]
        domain["<b>Domain (pure TS)</b><br/>status machine · vessel bookings ·<br/>fermentation maths · schedules · dates"]
        openapi["<b>openapi.ts</b><br/>OpenAPI 3.1 built from the Zod schemas"]
        dbmod["<b>db/</b><br/>Drizzle schema, pool, migrator, seed"]
    end
    pg[("PostgreSQL 16")]

    hooks --> pages
    hooks --> api
    pages --> services
    api --> services
    services --> validation
    services --> domain
    services --> dbmod
    api --> openapi
    openapi --> validation
    dbmod --> pg

    classDef comp fill:#fdf0dc,stroke:#b7791f,color:#1f2a1c
    classDef pure fill:#e8efdf,stroke:#3f5f2a,color:#1f2a1c
    class hooks,pages,api,validation,services,openapi,dbmod comp
    class domain pure
```

<sub>Source: [diagrams/c4-component.mmd](diagrams/c4-component.mmd) · rendered: [diagrams/c4-component.svg](diagrams/c4-component.svg)</sub>

```
src/
├── hooks.server.ts            session from cookie or bearer, page guard, security headers
├── lib/
│   ├── domain/                pure TypeScript, no I/O: the business rules
│   │   ├── status.ts          batch lifecycle and transition guards
│   │   ├── vessels.ts         bookings, conflicts, next free start, capacity, overruns
│   │   ├── readings.ts        ABV, attenuation, stability, progress, readiness
│   │   ├── schedule.ts        day offsets → due dates, agenda buckets
│   │   ├── kinds.ts           what is fermenting: gravity or pH, headspace
│   │   └── dates.ts           calendar days and wall-clock times in a time zone
│   ├── server/
│   │   ├── services/          use cases: validate, load, apply domain rules, write
│   │   ├── db/                Drizzle schema, pool, migrator, demo seed
│   │   ├── validation.ts      Zod schemas shared by forms, API and OpenAPI
│   │   ├── openapi.ts         OpenAPI 3.1 document
│   │   ├── http.ts            REST helpers: api() wrapper, JSON errors, rate limit
│   │   ├── forms.ts           form-action helpers: attempt(), formValues()
│   │   └── auth/              scrypt hashing, tokens, rate limiter
│   ├── components/            Svelte 5 components (chart, board, transition panel, …)
│   └── format.ts              display helpers
└── routes/
    ├── api/v1/**/+server.ts   REST handlers (thin)
    └── **/+page.server.ts     page loads and form actions (thin)
```

The rule of thumb: **routes adapt, services decide, the domain computes.** Route files only translate
HTTP or forms to service calls. Services own transactions and authorization (every query is scoped to
the signed-in user). The domain is pure and has most of the unit tests.

## Frontend structure

| Route                                       | Purpose                                                                              |
| ------------------------------------------- | ------------------------------------------------------------------------------------ |
| `/`                                         | Landing page; signed-in users go to `/today`                                         |
| `/login`, `/register`                       | Sign-in and sign-up (rate limited); time zone taken from the browser                 |
| `/today`                                    | Overdue, due-today and upcoming steps; fermenting batches; upcoming starts; overruns |
| `/batches`                                  | Fermenting, planned, finished and all batches                                        |
| `/batches/new`                              | Plan a batch; booking conflicts offer "Use <date> instead"                           |
| `/batches/[id]`                             | Next step, progress, chart, readings, schedule, booking, timeline                    |
| `/batches/[id]/edit`                        | Edit or delete; vessel and start date only while planned                             |
| `/vessels`                                  | Vessel board (Gantt), vessel cards, add a vessel                                     |
| `/vessels/[id]`                             | Bookings, free windows, history, edit, archive or delete                             |
| `/recipes`, `/recipes/new`, `/recipes/[id]` | Recipes with step schedules                                                          |
| `/settings`                                 | Profile and time zone, password, delete account                                      |

Pages are server-rendered. Forms post to SvelteKit actions and are enhanced with `enhance` (wrapped as
a Svelte attachment in `src/lib/enhance.ts`), so they work without JavaScript. Svelte 5 runes are used
throughout; Tailwind CSS 4 provides styling with theme tokens in `src/routes/layout.css`. On phones a
bottom navigation bar replaces the top links.

## Key flows

### Sign-in and sessions

```mermaid
sequenceDiagram
    autonumber
    actor B as Brewer (browser)
    participant H as hooks.server.ts
    participant A as /login action
    participant S as auth service
    participant DB as PostgreSQL

    B->>A: POST /login (email, password)
    A->>A: rate limit per IP (10 / 15 min)
    A->>S: login(values)
    S->>DB: SELECT user WHERE lower(email) = $1
    S->>S: scrypt verify (dummy hash if unknown → same timing)
    alt wrong email or password
        S-->>A: 401 AppError
        A-->>B: form fails with one generic message
    else ok
        S->>S: token = 32 random bytes
        S->>DB: INSERT session (id = sha256(token), expires_at)
        S-->>A: user, token, expiresAt
        A-->>B: 303 → /today + Set-Cookie fermentry_session (HttpOnly, SameSite=Lax)
    end

    B->>H: GET /today (cookie)
    H->>DB: session JOIN user WHERE id = sha256(token) AND not expired
    opt less than half the lifetime left
        H->>DB: UPDATE expires_at (sliding)
        H-->>B: refreshed cookie
    end
    H->>H: locals.user = user
    H-->>B: page rendered for the user

    Note over B,H: API clients send Authorization: Bearer <token> instead of the cookie
```

<sub>Source: [diagrams/sequence-auth.mmd](diagrams/sequence-auth.mmd) · rendered: [diagrams/sequence-auth.svg](diagrams/sequence-auth.svg)</sub>

### Planning a batch (the core flow)

```mermaid
sequenceDiagram
    autonumber
    actor B as Brewer
    participant P as /batches/new action
    participant S as batches service
    participant D as domain (vessels.ts)
    participant DB as PostgreSQL

    B->>P: POST name, recipe, vessel, volume, start
    P->>S: createBatch(user, values)
    S->>S: Zod validation (422 with per-field messages)
    S->>DB: vessel (owned, not archived) and recipe (owned)
    S->>D: checkCapacity(volume, capacity, kind)
    alt does not fit
        S-->>B: 422 volumeLiters
    end
    S->>DB: bookings of the vessel (planned, fermenting, conditioning)
    S->>D: effectiveBookings → findConflicts([start, start + duration))
    alt overlaps another batch
        S->>D: nextFreeStart(vessel, bookings, start, duration)
        S-->>P: 409 conflict + details.suggestedStart
        P-->>B: message and "Use <date> instead" button
    else free
        S->>DB: BEGIN
        S->>DB: INSERT batch (booking columns)
        Note right of DB: EXCLUDE USING gist (vessel_id =, daterange &&)<br/>rejects a concurrent overlap (23P01 → 409)
        S->>DB: INSERT batch_tasks copied from recipe steps
        S->>DB: INSERT batch_event (null → planned)
        S->>DB: COMMIT
        S-->>P: batch detail
        P-->>B: 303 → /batches/{id}?planned=1
    end
```

<sub>Source: [diagrams/sequence-plan-batch.mmd](diagrams/sequence-plan-batch.mmd) · rendered: [diagrams/sequence-plan-batch.svg](diagrams/sequence-plan-batch.svg)</sub>

### Batch lifecycle

```mermaid
stateDiagram-v2
    direction LR
    [*] --> planned : plan (books vessel)
    planned --> fermenting : start (day 0, schedule anchors here)
    planned --> [*] : delete (nothing spoiled)
    fermenting --> conditioning : condition (optionally rack to another vessel)
    fermenting --> packaged : package (needs a gravity reading for sugar ferments)
    conditioning --> packaged : package
    fermenting --> dumped : dump (needs a reason)
    conditioning --> dumped : dump
    packaged --> completed : complete
    completed --> [*]
    dumped --> [*]

    note right of planned
        planned, fermenting and conditioning
        hold the vessel: their bookings
        may not overlap (exclusion constraint)
    end note
```

<sub>Source: [diagrams/state-batch.mmd](diagrams/state-batch.mmd) · rendered: [diagrams/state-batch.svg](diagrams/state-batch.svg)</sub>

```mermaid
sequenceDiagram
    autonumber
    actor B as Brewer
    participant S as batches service
    participant M as domain (status.ts)
    participant DB as PostgreSQL

    B->>S: POST /batches/{id}/transitions {to: "conditioning", on, vesselId}
    S->>DB: BEGIN, then SELECT batch FOR UPDATE
    S->>DB: count gravity readings
    S->>M: checkTransition(context, request)
    alt illegal from this status
        M-->>S: problem on "to"
        S-->>B: 409 invalid_transition
    else date in future / before last step / dump without note / no FG for packaging
        S-->>B: 422 with field messages
    end
    opt racking into another vessel
        S->>DB: target vessel owned, not archived, big enough
        S->>DB: bookings of target vessel
        S->>S: assertBookable([on, max(until, on+1)))
    end
    S->>DB: UPDATE batch (status, dates, vessel, booking)
    S->>DB: INSERT batch_event (from, to, on, note, from/to vessel)
    S->>DB: COMMIT
    S-->>B: batch detail with new allowedTransitions
```

<sub>Source: [diagrams/sequence-transition.mmd](diagrams/sequence-transition.mmd) · rendered: [diagrams/sequence-transition.svg](diagrams/sequence-transition.svg)</sub>

### Readings and readiness

A reading has at least one of gravity, pH and temperature. The batch page and Today compute
`progress()` from all readings ([ADR 0004](adr/0004-readiness-from-readings-and-simple-abv.md)):
original gravity (entered or first reading), current gravity, ABV, attenuation, progress to the
target FG, drop per day, a rough days-to-target estimate, the stable-gravity check, latest pH against
the target, and readings outside the batch's temperature range.

## Data flow

```mermaid
flowchart LR
    brewer(["Brewer<br/>(browser or API client)"])
    system(("0<br/>Fermentry"))
    store[("PostgreSQL<br/>fermentry data")]

    brewer -- "sign-up / sign-in details" --> system
    brewer -- "vessels, recipes, batch plans,<br/>status changes, readings, ticks" --> system
    system -- "session cookie or bearer token" --> brewer
    system -- "today's agenda, vessel board,<br/>batch progress, warnings, conflicts" --> brewer
    system <-- "rows (SQL)" --> store
```

<sub>Source: [diagrams/dfd-level0.mmd](diagrams/dfd-level0.mmd) · rendered: [diagrams/dfd-level0.svg](diagrams/dfd-level0.svg)</sub>

```mermaid
flowchart TB
    bin(["Brewer"])

    p1(("1 Authenticate"))
    p2(("2 Manage vessels<br/>& recipes"))
    p3(("3 Plan & book<br/>batches"))
    p4(("4 Run batch<br/>lifecycle"))
    p5(("5 Log readings<br/>& tick tasks"))

    d1[("D1 users & sessions")]
    d2[("D2 vessels")]
    d3[("D3 recipes & steps")]
    d4[("D4 batches & events<br/>(vessel bookings)")]
    d5[("D5 tasks & readings")]

    p6(("6 Build views<br/>today · board · progress"))
    bout(["Brewer"])

    bin -- "credentials" --> p1
    bin -- "vessel & recipe forms" --> p2
    bin -- "plan / move / extend" --> p3
    bin -- "start · rack · package · dump" --> p4
    bin -- "readings, ticks, extra steps" --> p5

    p1 <--> d1
    p2 --> d2
    p2 --> d3
    p3 -. "reads capacity" .- d2
    p3 -. "reads steps, targets" .- d3
    p3 <-- "bookings" --> d4
    p3 -- "copied steps" --> d5
    p4 <--> d4
    p4 -. "reads gravity count" .- d5
    p5 --> d5

    d2 --> p6
    d4 --> p6
    d5 --> p6

    p1 -- "session" --> bout
    p3 -- "409 + next free date" --> bout
    p6 -- "agenda, ABV, readiness,<br/>warnings, vessel board" --> bout
```

<sub>Source: [diagrams/dfd-level1.mmd](diagrams/dfd-level1.mmd) · rendered: [diagrams/dfd-level1.svg](diagrams/dfd-level1.svg)</sub>

## Cross-cutting concerns

| Concern          | How                                                                                                                                                              |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication   | scrypt password hashes; 256-bit session tokens stored as SHA-256 hashes; 30-day sliding expiry; httpOnly SameSite=Lax cookie for pages, bearer token for the API |
| Authorization    | Every service query filters by the signed-in user; other users' records return 404. A composite foreign key keeps batches in their owner's vessels.              |
| Validation       | Zod schemas in `validation.ts` for forms and API; database CHECK constraints as a second line                                                                    |
| Errors           | `AppError` → JSON `{ error: { code, message, fields?, details? } }` for the API, `fail()` with field messages for forms; unknown errors are logged, not leaked   |
| Concurrency      | Transitions and edits lock the batch row (`FOR UPDATE`); vessel overlaps are excluded by the database                                                            |
| Time             | Calendar days are ISO strings with UTC arithmetic; "today" is computed in the user's zone; `datetime-local` input is converted from the user's zone              |
| Security headers | CSP (SvelteKit `csp` with nonces), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`; API responses `Cache-Control: no-store`                    |
| CSRF             | SvelteKit's origin check for form posts; the API requires `application/json` bodies                                                                              |
| Rate limiting    | Sign-in and sign-up: 10 attempts per IP per 15 minutes (in memory)                                                                                               |
| Observability    | `/api/v1/health` checks the database; unexpected errors go to stderr                                                                                             |
| Accessibility    | Labelled inputs, `aria-invalid` with messages, skip link, visible focus, `role="img"` charts with a text summary plus the readings table                         |

## Deployment

```mermaid
flowchart TB
    subgraph user["Brewer's device"]
        browser["Web browser"]
    end

    subgraph host["Docker host: docker compose up --build"]
        direction TB
        subgraph migc["container: migrate (one-shot)"]
            tsx["image target <b>tools</b><br/>tsx scripts/migrate.ts<br/>+ scripts/seed.ts when SEED_DEMO=true"]
        end
        subgraph webc["container: web"]
            node["image target <b>runtime</b><br/>node:22-alpine, USER node<br/>node build → SvelteKit on :3000<br/>healthcheck /api/v1/health"]
        end
        subgraph dbc["container: db"]
            pg[("postgres:16-alpine<br/>PostgreSQL :5432")]
            vol[["named volume db-data"]]
        end
    end

    browser -- "HTTP :3000<br/>(HTTPS via a reverse proxy in production)" --> node
    tsx -- "DATABASE_URL" --> pg
    node -- "DATABASE_URL" --> pg
    pg --- vol
    tsx -. "must finish first<br/>(service_completed_successfully)" .-> node
```

<sub>Source: [diagrams/deployment.mmd](diagrams/deployment.mmd) · rendered: [diagrams/deployment.svg](diagrams/deployment.svg)</sub>

`docker compose up --build` starts PostgreSQL, runs the migrate job (which resets the demo accounts
unless `SEED_DEMO=false`), then starts the web container. In production put it behind a reverse proxy
that terminates TLS and set `ORIGIN` to the public `https://` URL (cookies then become `Secure`). See
[HOW-TO.md](HOW-TO.md#deploy-behind-a-reverse-proxy).

## Known limitations

- **Single instance rate limiting.** The sign-in limiter is in memory; several instances would need a
  shared store such as Redis.
- **Overruns are enforced by the service.** A running batch past its booked end blocks new bookings
  in the service, not in the database ([ADR 0003](adr/0003-vessel-bookings-as-exclusion-constraint.md)).
- **One vessel at a time per batch.** Earlier stints before racking are kept as events, not ranges.
- **Metric units only.** Litres and °C; specific gravity (no Plato or Brix conversion yet).
- **No sharing.** Each account is private; there are no households or clubs yet.
- **No notifications.** Due steps show on Today; there are no emails or push reminders.
- **Docker images were not built in the authoring environment** (no registry access there). CI builds
  both image targets on every push.
