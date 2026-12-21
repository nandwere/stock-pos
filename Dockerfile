# syntax=docker/dockerfile:1.7
# Targets:  runner  (default, the app)   |   migrate  (one-off: prisma migrate deploy)
ARG NODE_VERSION=22

# ── deps: all dependencies, cached until the lockfile changes ───────────
FROM node:${NODE_VERSION}-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package.json yarn.lock ./
RUN --mount=type=cache,target=/usr/local/share/.cache/yarn yarn install --frozen-lockfile

# ── build ─────────────────────────────────────────────────────────────
FROM deps AS build
WORKDIR /app
COPY . .
# Prisma only needs a URL to exist at build time; nothing connects. The real one comes from the server's .env at runtime.
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build" \
    NEXT_TELEMETRY_DISABLED=1
# NEXT_PUBLIC_* values are baked into the browser bundle, so they must be build args.
ARG NEXT_PUBLIC_API_URL=""
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
RUN npx prisma generate && yarn build

# ── migrate: has the prisma CLI + migrations, used only for `prisma migrate deploy` ─
FROM deps AS migrate
WORKDIR /app
COPY package.json prisma.config.ts ./
COPY prisma ./prisma
ENV NODE_ENV=production
CMD ["npx", "prisma", "migrate", "deploy"]

# ── runner: standalone server, no dev dependencies ────────────────────
FROM node:${NODE_VERSION}-alpine AS runner
RUN apk add --no-cache tzdata wget
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    TZ=Africa/Nairobi
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" >/dev/null || exit 1
CMD ["node", "server.js"]
