---
status: accepted
date: 2026-12-25
---

# Vessel bookings as half-open date ranges guarded by an exclusion constraint

## Context and problem statement

A fermenter holds one batch at a time. Brewers plan weeks ahead ("the stout goes in the conical after
the IPA"), batches run late, and two browser tabs (or a script and a person) can book the same vessel
at the same moment. How do we model and enforce vessel availability?

## Decision drivers

- No double bookings, even under concurrent requests.
- Back-to-back batches must be allowed (the vessel is cleaned and refilled the day one comes out).
- A useful answer when a booking fails: what is in the way, and when it is free.
- Racking into another vessel should free the first one.
- A batch running late must still count as occupying its vessel.

## Considered options

1. A booking per batch as two `date` columns, `[occupied_from, occupied_until)`, checked in the
   service and enforced by `EXCLUDE USING gist (vessel_id WITH =, daterange(...) WITH &&)` limited to
   batches that hold a vessel.
2. Service-level checks only, with a `SELECT ... FOR UPDATE` on the vessel row.
3. A separate `vessel_bookings` table with one row per stint.

## Decision outcome

Chosen option 1.

- The range is half-open: a batch until the 15th and one from the 15th don't overlap.
- Only `planned`, `fermenting` and `conditioning` batches take part (the constraint's `WHERE`
  clause). Packaging or dumping sets `occupied_until` to that day and releases the vessel.
- Racking (`fermenting → conditioning` with a new `vesselId`) moves the batch and restarts its
  booking from the racking day; the old vessel is free from then on. The event row keeps the history.
- The service checks first, with pure functions in `src/lib/domain/vessels.ts`, so it can explain the
  clash and suggest `nextFreeStart` (returned as `details.suggestedStart`). The constraint is the
  backstop: a concurrent insert that slips past the check fails with `23P01`, which is turned into the
  same 409.
- A running batch past its booked end is treated as occupying the vessel until tomorrow
  (`effectiveBookings`) for conflict checks, the vessel board and "free from" dates. The stored range
  is not changed behind the brewer's back; they extend the booking or package the batch.

### Consequences

- Good: an integration test fires six simultaneous bookings and exactly one wins.
- Good: the board, availability endpoint and conflict messages all use the same pure functions.
- Bad: the history of earlier stints (before racking) lives only in `batch_events`, not as ranges.
  A `vessel_bookings` table (option 3) would keep them; it can be added later without changing the
  API.
- Bad: overruns are enforced by the service, not the database: the stored range has ended, so a
  direct SQL insert could still book the vessel. Today's screen flags such a "blocked" start.
