---
status: accepted
date: 2026-12-25
---

# Drizzle ORM with generated SQL migrations and a custom one

## Context and problem statement

The schema leans on PostgreSQL: CHECK constraints tie lifecycle dates to the batch status, a
composite foreign key keeps batches in their owner's vessels, and an exclusion constraint stops
double-booked vessels. How do we define the schema and evolve it?

## Decision drivers

- Type-safe queries in TypeScript without a code generator step at runtime.
- Reviewable, plain SQL migrations committed to the repository.
- Room for PostgreSQL features the ORM can't express.
- CI must catch a schema change that has no migration.

## Considered options

1. Drizzle ORM: schema in TypeScript, `drizzle-kit generate` writes SQL migrations, custom SQL
   migrations for anything else.
2. Prisma with hand-written SQL migrations.
3. Kysely with hand-written migrations and generated types.

## Decision outcome

Chosen option 1. `src/lib/server/db/schema.ts` defines tables, enums, CHECK constraints, indexes and
the composite foreign key; `drizzle/0000_init.sql` is generated from it. The exclusion constraint
(and the `btree_gist` extension it needs) lives in the custom migration
`drizzle/0001_vessel_booking_exclusion.sql`. Migrations run with Drizzle's migrator from
`scripts/migrate.ts` (and from the integration-test setup and the Docker `migrate` job).

### Consequences

- Good: queries are typed from the same schema the migrations come from.
- Good: `numeric` columns use `mode: 'number'`, so gravities and litres arrive as numbers.
- Good: CI runs `drizzle-kit check` and `drizzle-kit generate` and fails if a migration file would
  appear, so schema drift can't be merged.
- Bad: custom migrations are invisible to Drizzle's snapshots; the exclusion constraint is documented
  in docs/DATABASE.md and covered by integration tests so it doesn't get lost.
- Bad: `btree_gist` must be available. It ships with PostgreSQL and is a trusted extension (the
  database owner can create it), but some managed hosts need it enabled first.
