# How-to guides

Short recipes for specific tasks. For a first walk-through, see the [tutorial](TUTORIAL.md).

## Rack a batch into another vessel

On the batch page choose **Move to conditioning**, pick the vessel under **Rack into**, set the date
and confirm. The new vessel must be big enough and free from that date. The first vessel is free from
the racking day, and the timeline records "Racked from … to …".

API: `POST /api/v1/batches/{id}/transitions` with `{ "to": "conditioning", "vesselId": "…", "on": "2026-12-20" }`.

## Extend a booking when a batch runs late

A fermenting batch past its expected end shows a warning on **Today** and on the batch page, and
still blocks its vessel. Under **Vessel booking**, set **Free again on** to a later date and choose
**Update booking**. If another batch is booked in the vessel by then, Fermentry says which.

API: `PATCH /api/v1/batches/{id}` with `{ "expectedEnd": "2027-01-10" }`.

## Move a planned batch

Open the batch, choose **Edit**, change the vessel or start date and save. The booking keeps its
length. If it clashes, the error offers the next free date. Started batches can't change vessel or
start date; rack them instead.

## Dump a batch that went wrong

Choose **Dump batch**, say what happened, and confirm. The vessel is freed and the reason stays in
the timeline. Delete a batch only when you don't want any record of it.

## Retire a vessel

Open the vessel and choose **Archive**. Archived vessels keep their history but take no new batches.
A vessel that never held a batch can be deleted instead. Planned or running batches must be moved or
finished first.

## Use the REST API from a script

Sign in with `POST /api/v1/auth/login` and send the returned token as `Authorization: Bearer …`. See
[API.md](API.md) for every endpoint and an end-to-end `curl` example, or load
[openapi.yaml](openapi.yaml) into any OpenAPI tool.

## Reset the demo data

```bash
npm run db:seed          # local
docker compose run --rm migrate   # Docker: re-runs migrations and the seed
```

Only the two demo accounts are reset; other accounts are untouched. Set `SEED_DEMO=false` on the
`migrate` service to skip seeding in Docker.

## Deploy behind a reverse proxy

1. Build and start: `docker compose up -d --build`, or build the `runtime` image and run it with
   `DATABASE_URL` pointing at your PostgreSQL 16 (with `btree_gist` available).
2. Run migrations once per release with the `tools` image (`npx tsx scripts/migrate.ts`).
3. Put a TLS-terminating proxy (Caddy, nginx, Traefik) in front of port 3000.
4. Set `ORIGIN=https://your.domain`. Session cookies become `Secure` automatically
   (`COOKIE_SECURE=auto`).
5. Set `SEED_DEMO=false` so the demo accounts are not created in production.

## Run the tests

```bash
createdb fermentry_test     # once; or let docker compose's db serve it
npm test                    # unit + component + integration (needs PostgreSQL)
npm run test:unit           # no database needed
npm run build && npm run test:e2e   # Playwright against the built app and a seeded database
```

Set `CHROME_PATH=/usr/bin/google-chrome` to use an installed Chrome for Playwright instead of
downloading Chromium.
