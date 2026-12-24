# syntax=docker/dockerfile:1
# Fermentry — multi-stage image.
#   target "runtime": the SvelteKit server (web UI + REST API), production dependencies only
#   target "tools":   migrations and the demo seed (needs the TypeScript sources and tsx)

ARG NODE_VERSION=22-alpine

FROM node:${NODE_VERSION} AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --ignore-scripts

FROM deps AS build
COPY . .
RUN npx svelte-kit sync && npm run build

FROM deps AS tools
COPY . .
ENV NODE_ENV=production
# Apply migrations, then (unless SEED_DEMO=false) reset the demo accounts.
CMD ["sh", "-c", "npx tsx scripts/migrate.ts && if [ \"${SEED_DEMO:-true}\" = \"true\" ]; then npx tsx scripts/seed.ts; fi"]

FROM node:${NODE_VERSION} AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOST=0.0.0.0
COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/build ./build
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3000/api/v1/health > /dev/null || exit 1
CMD ["node", "build"]
