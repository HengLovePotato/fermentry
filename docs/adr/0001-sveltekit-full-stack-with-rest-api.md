---
status: accepted
date: 2026-12-25
---

# SvelteKit full stack: pages and the REST API in one deployable

## Context and problem statement

Fermentry needs a multi-screen web UI and a JSON API that scripts and other apps (for example a
bridge for a digital hydrometer) can use. The daily-app portfolio rotates stacks; this slot's turn is
SvelteKit + Drizzle + PostgreSQL. How should the UI and the API be split?

## Decision drivers

- One command to run the whole thing locally and in Docker.
- The same validation and business rules for forms and API calls.
- Pages that work without JavaScript (forms post and redirect), enhanced when it is there.
- A small codebase one person can hold in their head.

## Considered options

1. SvelteKit for both: server-rendered pages with form actions, plus `+server.ts` REST handlers
   under `/api/v1`, all calling the same service layer.
2. SvelteKit front end calling a separate API server (Hono, Fastify or NestJS).
3. A single-page app talking only to the REST API.

## Decision outcome

Chosen option 1. Page actions and REST handlers are thin adapters over `src/lib/server/services`,
which validate with shared Zod schemas and call pure domain functions in `src/lib/domain`.

### Consequences

- Good: one process, one image, one port. No CORS. The web app's forms are also a reference client of
  the services the API uses.
- Good: progressive enhancement for free (`use:enhance` through a Svelte attachment).
- Good: integration tests start the real SvelteKit server with Vite and hit the real API.
- Bad: the API and the UI scale together; splitting later means extracting the service layer, which
  is already framework-free apart from the route adapters.
- Bad: two authentication transports (cookie for pages, bearer token for the API) must both be
  handled in `hooks.server.ts`.

## More information

The OpenAPI document is generated from the same Zod schemas (`src/lib/server/openapi.ts`), and a unit
test fails when a route handler and the document disagree.
