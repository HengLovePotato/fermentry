# Architecture decision records

Decisions that shape Fermentry, written in the [MADR](https://adr.github.io/madr/) format. Each record
says what was decided, why, and what it costs. A record is never edited to change its decision: a
new record supersedes it.

| No.                                                     | Decision                                                                    | Status   | Date       |
| ------------------------------------------------------- | --------------------------------------------------------------------------- | -------- | ---------- |
| [0001](0001-sveltekit-full-stack-with-rest-api.md)      | SvelteKit full stack: pages and the REST API in one deployable              | Accepted | 2026-12-25 |
| [0002](0002-drizzle-with-generated-sql-migrations.md)   | Drizzle ORM with generated SQL migrations and a custom one                  | Accepted | 2026-12-25 |
| [0003](0003-vessel-bookings-as-exclusion-constraint.md) | Vessel bookings as half-open date ranges guarded by an exclusion constraint | Accepted | 2026-12-25 |
| [0004](0004-readiness-from-readings-and-simple-abv.md)  | Readiness from recent readings, ABV by the simple formula                   | Accepted | 2026-12-25 |

## Adding a record

Copy the newest record, number it one higher, set the status to `Proposed`, and open a pull request.
Link it from this table once it is accepted.
