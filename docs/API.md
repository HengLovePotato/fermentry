# REST API reference

Base URL: `/api/v1`. All bodies are JSON (`Content-Type: application/json`). The full machine-readable
description is [openapi.yaml](openapi.yaml) (OpenAPI 3.1), also served by the app at
`/api/v1/openapi.json`. It is generated from the same Zod schemas the handlers validate with, so the
two can't drift (`npm run openapi:export`; CI checks it is up to date).

## Authentication

Register or sign in to get a token, then send it as a bearer token:

```bash
curl -s -X POST localhost:3000/api/v1/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"demo@fermentry.app","password":"fermentry-demo"}'
# → { "user": {…}, "token": "Xb3…", "expiresAt": "2027-01-24T…" }

curl -s localhost:3000/api/v1/today -H "authorization: Bearer $TOKEN"
```

The web UI uses the same session through an httpOnly cookie (`fermentry_session`). Sessions last 30
days and slide while in use. Sign-in and sign-up are limited to 10 attempts per IP per 15 minutes
(`429` with `Retry-After`).

## Errors

Every error has the same shape:

```json
{
  "error": {
    "code": "conflict",
    "message": "This vessel is booked by “IPA #4” (2026-12-16 → 2027-01-06). It is next free for that long from 2027-01-29.",
    "fields": { "plannedStart": "This vessel is booked by …" },
    "details": {
      "suggestedStart": "2027-01-29",
      "conflicts": [
        {
          "batchId": "…",
          "name": "IPA #4",
          "from": "2026-12-16",
          "until": "2027-01-06",
          "overrun": false
        }
      ]
    }
  }
}
```

| Status | `code`               | When                                                               |
| ------ | -------------------- | ------------------------------------------------------------------ |
| 400    | `bad_request`        | Body is not valid JSON                                             |
| 401    | `unauthorized`       | No or expired session; wrong email or password                     |
| 404    | `not_found`          | Doesn't exist, or belongs to someone else                          |
| 409    | `conflict`           | Vessel already booked, duplicate name, vessel still in use         |
| 409    | `invalid_transition` | The batch can't move to that status from where it is               |
| 415    | `bad_request`        | Body is not `application/json`                                     |
| 422    | `validation_failed`  | Field errors in `fields`, keyed by path (e.g. `steps.2.dayOffset`) |
| 429    | `rate_limited`       | Too many sign-in attempts                                          |

## Endpoints

| Method | Path                         | Purpose                                                                     |
| ------ | ---------------------------- | --------------------------------------------------------------------------- |
| POST   | `/auth/register`             | Create an account (201, returns a session)                                  |
| POST   | `/auth/login`                | Sign in                                                                     |
| POST   | `/auth/logout`               | End this session (204)                                                      |
| GET    | `/auth/me`                   | The signed-in user                                                          |
| PATCH  | `/auth/me`                   | Change `displayName` or `timeZone`                                          |
| DELETE | `/auth/me`                   | Delete the account; body `{ "password": "…" }`                              |
| POST   | `/auth/password`             | Change the password; other sessions are signed out                          |
| GET    | `/vessels`                   | List vessels (`?archived=true` for archived)                                |
| POST   | `/vessels`                   | Add a vessel                                                                |
| GET    | `/vessels/{id}`              | Vessel with current/next booking, bookings, free windows, history           |
| PATCH  | `/vessels/{id}`              | Edit; `archived: true/false` to archive or restore                          |
| DELETE | `/vessels/{id}`              | Delete a vessel that never held a batch (otherwise 409: archive it)         |
| GET    | `/vessels/{id}/availability` | `?from=&days=`: free for that long? next free start?                        |
| GET    | `/board`                     | Vessel board: `?from=&weeks=` (2–26)                                        |
| GET    | `/recipes`                   | List recipes with step and batch counts                                     |
| POST   | `/recipes`                   | Create a recipe with `steps: [{ dayOffset, title, notes? }]`                |
| GET    | `/recipes/{id}`              | Recipe with steps                                                           |
| PUT    | `/recipes/{id}`              | Replace a recipe and its steps                                              |
| DELETE | `/recipes/{id}`              | Delete (batches keep their copied steps)                                    |
| GET    | `/batches`                   | `?view=active` (default), `planned`, `finished`, `all`                      |
| POST   | `/batches`                   | Plan a batch: books the vessel, copies recipe steps and targets             |
| GET    | `/batches/{id}`              | Batch with tasks, readings, events, progress, allowed transitions, warnings |
| PATCH  | `/batches/{id}`              | Edit; move a planned batch (`vesselId`, `plannedStart`); `expectedEnd`      |
| DELETE | `/batches/{id}`              | Delete a batch and its data                                                 |
| POST   | `/batches/{id}/transitions`  | `{ to, on?, note?, vesselId? }`                                             |
| GET    | `/batches/{id}/readings`     | Readings, oldest first                                                      |
| POST   | `/batches/{id}/readings`     | `{ takenAt?, gravity?, ph?, temperatureC?, note? }`                         |
| DELETE | `/readings/{id}`             | Delete a reading                                                            |
| POST   | `/batches/{id}/tasks`        | Add a step by `dayOffset` or `dueOn`                                        |
| PATCH  | `/tasks/{id}`                | Edit a step, or `{ "done": true }` / `false`                                |
| DELETE | `/tasks/{id}`                | Delete a step                                                               |
| GET    | `/today`                     | Agenda (overdue, today, next 7 days), active batches, starts, overruns      |
| GET    | `/health`                    | `{ status, database }`, 503 when the database is down                       |
| GET    | `/openapi.json`              | The OpenAPI document                                                        |

## Rules worth knowing

- **Bookings are half-open** `[from, until)`. A batch may start on the day another one ends.
- **A running batch past its booked end** still counts as being in its vessel until tomorrow; its
  bookings show `overrun: true`.
- **Transitions:** `planned → fermenting → (conditioning) → packaged → completed`, and `fermenting`
  or `conditioning → dumped` (needs a `note`). `on` defaults to today in your time zone, can't be in
  the future, and can't be before the previous step. Packaging beer, wine, cider or mead needs at
  least one gravity reading.
- **Racking:** `{ "to": "conditioning", "vesselId": "…" }` moves the batch into another vessel; the
  booking there starts on `on`, and the first vessel is free from that day.
- **`takenAt`** accepts an ISO instant with an offset (`2026-12-25T00:30:00Z`) or a wall-clock time
  in your time zone (`2026-12-25T08:30`). It defaults to now and can't be in the future.
- **Units:** litres, °C, specific gravity (e.g. `1.050`, three decimals), pH (two decimals).

## Example: plan, start and read

```bash
H='content-type: application/json'
A="authorization: Bearer $TOKEN"

VESSEL=$(curl -s -X POST localhost:3000/api/v1/vessels -H "$H" -H "$A" \
  -d '{"name":"Carboy","kind":"carboy","capacityLiters":23}' | jq -r .id)

BATCH=$(curl -s -X POST localhost:3000/api/v1/batches -H "$H" -H "$A" \
  -d "{\"name\":\"Cider\",\"kind\":\"cider\",\"vesselId\":\"$VESSEL\",\"volumeLiters\":19,\"plannedStart\":\"$(date +%F)\",\"durationDays\":21,\"targetFg\":1.000}" | jq -r .id)

curl -s -X POST localhost:3000/api/v1/batches/$BATCH/transitions -H "$H" -H "$A" -d '{"to":"fermenting"}'
curl -s -X POST localhost:3000/api/v1/batches/$BATCH/readings -H "$H" -H "$A" -d '{"gravity":1.052,"temperatureC":16}'
curl -s localhost:3000/api/v1/batches/$BATCH -H "$A" | jq .progress
```
