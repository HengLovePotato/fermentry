# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-25

### Added

- Accounts: sign-up, sign-in, sign-out, profile and time zone, password change (signs out other
  sessions) and account deletion; scrypt hashing, hashed sliding sessions, sign-in rate limiting.
- Vessels: buckets, carboys, conicals, crocks, jars and kegs with capacity; archive and restore;
  delete when never used; bookings, free windows and history per vessel.
- Vessel board: a Gantt view of every vessel's bookings with today's line and overrun highlighting.
- Recipes with targets (OG, FG, pH, temperature range), a default booking length and a day-offset
  step schedule (including prep days before the start).
- Batches: plan into a vessel with capacity and headspace checks; overlapping bookings are refused
  with the next free start date (also enforced by a PostgreSQL exclusion constraint); move a planned
  batch; extend a booking.
- Batch lifecycle: planned → fermenting → conditioning → packaged → completed, or dumped with a
  reason; racking into another vessel; a gravity reading is required before packaging sugar
  ferments; full timeline of events.
- Running batches past their booked end keep holding their vessel and are flagged on Today.
- Step schedules copied from recipes, with due dates that follow the real start; add, tick off and
  delete steps.
- Readings of gravity, pH and temperature; ABV, apparent attenuation, progress to target, drop per
  day, a rough days-to-target estimate, stable-gravity and pH-target readiness, temperature alerts
  and a chart.
- Today screen: overdue, due-today and next-7-days steps, fermenting batches, upcoming starts,
  overruns and blocked starts, vessel usage.
- REST API under `/api/v1` with bearer tokens, consistent JSON errors and an OpenAPI 3.1 document
  generated from the validation schemas.
- Demo seed with two brewers and batches at every stage.
- Tests: domain unit tests, component tests, API integration tests against PostgreSQL and a real
  SvelteKit server (including concurrent bookings and database constraints), and Playwright
  end-to-end journeys on desktop and mobile.
- Docker Compose stack (db, migrate, web), GitHub Actions CI, Dependabot, issue and PR templates.
- Documentation: README, Diátaxis docs (tutorial, how-to, API, database, architecture), ADRs and
  Mermaid diagrams.

[Unreleased]: https://github.com/HengLovePotato/fermentry/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/HengLovePotato/fermentry/releases/tag/v0.1.0
