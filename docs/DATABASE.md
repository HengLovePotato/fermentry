# Database

PostgreSQL 16, accessed through [Drizzle ORM](https://orm.drizzle.team/). The schema is defined in
[`src/lib/server/db/schema.ts`](../src/lib/server/db/schema.ts); migrations are SQL files in
[`drizzle/`](../drizzle) ([ADR 0002](adr/0002-drizzle-with-generated-sql-migrations.md)).

## Entity-relationship diagram

```mermaid
erDiagram
    users ||--o{ sessions : "signs in with"
    users ||--o{ vessels : owns
    users ||--o{ recipes : writes
    users ||--o{ batches : brews
    recipes ||--o{ recipe_steps : "has steps"
    recipes |o--o{ batches : "template for"
    vessels ||--o{ batches : "booked by (vessel_id, user_id)"
    batches ||--o{ batch_tasks : "schedule"
    batches ||--o{ readings : "measured by"
    batches ||--o{ batch_events : "history"

    users {
        uuid id PK
        text email UK "unique on lower(email)"
        text display_name
        text password_hash "scrypt"
        text time_zone "IANA"
    }
    sessions {
        text id PK "sha256(token)"
        uuid user_id FK
        timestamptz expires_at
    }
    vessels {
        uuid id PK
        uuid user_id FK
        text name UK "per user, case-insensitive"
        vessel_kind kind
        numeric capacity_liters
        timestamptz archived_at
    }
    recipes {
        uuid id PK
        uuid user_id FK
        text name
        batch_kind kind
        int duration_days
        numeric target_og
        numeric target_fg
        numeric target_ph
        numeric temp_min_c
        numeric temp_max_c
    }
    recipe_steps {
        uuid id PK
        uuid recipe_id FK
        int day_offset "-14..365"
        text title
        int position
    }
    batches {
        uuid id PK
        uuid user_id FK
        uuid vessel_id FK
        uuid recipe_id FK "nullable"
        text name
        batch_kind kind
        batch_status status
        numeric volume_liters
        date planned_start
        date started_on
        date packaged_on
        date finished_on
        date occupied_from "booking [from, until)"
        date occupied_until
        numeric og
        numeric target_fg
        numeric target_ph
    }
    batch_tasks {
        uuid id PK
        uuid batch_id FK
        int day_offset
        text title
        timestamptz done_at
    }
    readings {
        uuid id PK
        uuid batch_id FK
        timestamptz taken_at
        numeric gravity
        numeric ph
        numeric temperature_c
    }
    batch_events {
        uuid id PK
        uuid batch_id FK
        batch_status from_status
        batch_status to_status
        date happened_on
        uuid from_vessel_id
        uuid to_vessel_id
    }
```

<sub>Source: [diagrams/erd.mmd](diagrams/erd.mmd) · rendered: [diagrams/erd.svg](diagrams/erd.svg)</sub>

## Tables

### `users`

| Column                     | Type        | Notes                    |
| -------------------------- | ----------- | ------------------------ |
| `id`                       | uuid PK     | `gen_random_uuid()`      |
| `email`                    | text        | unique on `lower(email)` |
| `display_name`             | text        | 1–60 characters (CHECK)  |
| `password_hash`            | text        | `scrypt$N$r$p$salt$hash` |
| `time_zone`                | text        | IANA zone, default `UTC` |
| `created_at`, `updated_at` | timestamptz |                          |

### `sessions`

| Column       | Type        | Notes                                                      |
| ------------ | ----------- | ---------------------------------------------------------- |
| `id`         | text PK     | SHA-256 of the token (the token itself is never stored)    |
| `user_id`    | uuid FK     | → users, cascade                                           |
| `expires_at` | timestamptz | sliding: extended when less than half the lifetime is left |

### `vessels`

| Column            | Type          | Notes                                           |
| ----------------- | ------------- | ----------------------------------------------- |
| `id`              | uuid PK       |                                                 |
| `user_id`         | uuid FK       | → users, cascade                                |
| `name`            | text          | unique per user, case-insensitive; 1–60 chars   |
| `kind`            | `vessel_kind` | bucket, carboy, conical, crock, jar, keg, other |
| `capacity_liters` | numeric(7,2)  | > 0 and ≤ 5000                                  |
| `notes`           | text          |                                                 |
| `archived_at`     | timestamptz   | archived vessels keep history, take no batches  |

### `recipes` and `recipe_steps`

| Column (recipes)                       | Type         | Notes                         |
| -------------------------------------- | ------------ | ----------------------------- |
| `name`, `kind` (`batch_kind`), `style` |              |                               |
| `duration_days`                        | int          | 1–730: default booking length |
| `target_og`, `target_fg`               | numeric(4,3) | FG < OG when both set (CHECK) |
| `target_ph`                            | numeric(4,2) |                               |
| `temp_min_c`, `temp_max_c`             | numeric(4,1) | min ≤ max (CHECK)             |

`recipe_steps`: `recipe_id` (cascade), `day_offset` (−14 to 365), `title`, `notes`, `position`.

### `batches`

| Column                            | Type           | Notes                                                           |
| --------------------------------- | -------------- | --------------------------------------------------------------- |
| `user_id`                         | uuid FK        | → users, cascade                                                |
| `vessel_id`                       | uuid           | FK `(vessel_id, user_id)` → `vessels(id, user_id)`, restrict    |
| `recipe_id`                       | uuid FK        | → recipes, `SET NULL` on delete                                 |
| `name`                            | text           | 1–80 characters                                                 |
| `kind`                            | `batch_kind`   | beer, wine, cider, mead, kombucha, vegetables, hot_sauce, other |
| `status`                          | `batch_status` | planned, fermenting, conditioning, packaged, completed, dumped  |
| `volume_liters`                   | numeric(7,2)   | > 0                                                             |
| `planned_start`                   | date           | as planned                                                      |
| `started_on`                      | date           | set exactly when status ≠ planned (CHECK)                       |
| `packaged_on`                     | date           | set exactly when packaged or completed (CHECK)                  |
| `finished_on`                     | date           | set exactly when completed or dumped (CHECK)                    |
| `occupied_from`, `occupied_until` | date           | the vessel booking `[from, until)`; `until ≥ from` (CHECK)      |
| `og`, `target_fg`                 | numeric(4,3)   | 0.980–1.200                                                     |
| `target_ph`                       | numeric(4,2)   | 0–14                                                            |
| `temp_min_c`, `temp_max_c`        | numeric(4,1)   | min ≤ max                                                       |

### `batch_tasks`

`batch_id` (cascade), `day_offset` (−14 to 365), `title` (1–120), `notes`, `position`, `done_at`.
Due dates are not stored: `due = (started_on ?? planned_start) + day_offset`.

### `readings`

`batch_id` (cascade), `taken_at` (timestamptz), `gravity` numeric(4,3) 0.980–1.200, `ph`
numeric(4,2) 0–14, `temperature_c` numeric(4,1) −20–100, `note`. CHECK: at least one measurement.

### `batch_events`

One row per status change (and one for creation): `from_status`, `to_status`, `happened_on`, `note`,
`from_vessel_id` / `to_vessel_id` for racking (set null if a vessel is deleted), `created_at` defaults
to `clock_timestamp()` so events written in one transaction keep their order.

## Constraints that carry business rules

| Constraint                     | Rule                                                                                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `batches_vessel_no_overlap`    | `EXCLUDE USING gist (vessel_id WITH =, daterange(occupied_from, occupied_until, '[)') WITH &&) WHERE status IN ('planned','fermenting','conditioning')` |
| `batches_vessel_owner_fk`      | a batch's vessel belongs to the same user                                                                                                               |
| `batches_started_when_running` | `(status = 'planned') = (started_on IS NULL)`                                                                                                           |
| `batches_packaged_dates`       | `packaged_on` is set exactly for packaged and completed batches                                                                                         |
| `batches_finished_dates`       | `finished_on` is set exactly for completed and dumped batches                                                                                           |
| `readings_has_measurement`     | a reading has gravity, pH or temperature                                                                                                                |
| `users_email_lower_key`        | one account per email, whatever the case                                                                                                                |
| `vessels_user_name_key`        | vessel names are unique per user, whatever the case                                                                                                     |

The exclusion constraint needs the `btree_gist` extension (for `uuid =` inside a GiST index). It is a
trusted extension, so the database owner can create it; migration `0001` does.

## Indexes

| Index                                         | For                                        |
| --------------------------------------------- | ------------------------------------------ |
| `batches_user_status_idx`                     | batch lists by status                      |
| `batches_vessel_idx`                          | bookings of a vessel by start              |
| `batches_vessel_no_overlap`                   | GiST index behind the exclusion constraint |
| `batch_tasks_batch_idx`                       | schedule of a batch in day order           |
| `readings_batch_time_idx`                     | readings of a batch in time order          |
| `batch_events_batch_idx`                      | timeline of a batch                        |
| `recipe_steps_recipe_idx`                     | steps of a recipe in order                 |
| `recipes_user_id_idx`, `sessions_user_id_idx` | owner lookups                              |

## Migrations

| File                                        | What                                                           |
| ------------------------------------------- | -------------------------------------------------------------- |
| `drizzle/0000_init.sql`                     | Generated from the schema: enums, tables, CHECKs, indexes, FKs |
| `drizzle/0001_vessel_booking_exclusion.sql` | Custom: `btree_gist` and the exclusion constraint              |

```bash
npm run db:migrate             # apply pending migrations to DATABASE_URL
npm run db:migrate -- --reset  # drop everything first (development only)
npm run db:generate            # after editing schema.ts: write the next migration
npm run db:seed                # reset the two demo accounts
```

CI fails when `schema.ts` changes without a migration (`drizzle-kit check` and a `drizzle-kit
generate` that must produce nothing). `tests/integration/database.test.ts` checks the constraints
directly against PostgreSQL.
