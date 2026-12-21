#!/usr/bin/env bash
# Runs ON THE SERVER (the GitHub workflow copies it over and calls it; you can also run it by hand):
#   cd /opt/stock-pos && IMAGE=ghcr.io/owner/stock-pos-system ./deploy.sh <tag>
# Pull the new image -> migrate the host database -> restart -> wait for /api/health -> roll back if it never goes healthy.
set -euo pipefail
cd "$(dirname "$0")"

TAG="${1:?usage: deploy.sh <image-tag>}"
: "${IMAGE:?set IMAGE, e.g. ghcr.io/owner/stock-pos-system}"
export IMAGE
PORT="$(grep -E '^PORT=' .env | cut -d= -f2 | tr -d '"' || true)"; PORT="${PORT:-3000}"
PREV="$(cat .last_tag 2>/dev/null || true)"

echo "==> Deploying $IMAGE:$TAG (previous: ${PREV:-none})"
export IMAGE_TAG="$TAG"
docker compose pull app
docker compose --profile tools pull migrate

echo "==> Backing up the database before migrating"
mkdir -p backups
DB_URL="$(grep -E '^DATABASE_URL=' .env | cut -d= -f2- | tr -d '"')"
if command -v pg_dump >/dev/null; then
  pg_dump "${DB_URL%%\?*}" | gzip > "backups/pre-$TAG-$(date +%Y%m%d-%H%M%S).sql.gz"
  ls -1t backups/*.sql.gz 2>/dev/null | tail -n +11 | xargs -r rm -f   # keep the last 10
else
  echo "   pg_dump not found on the host, skipping backup"
fi

echo "==> Applying migrations"
docker compose --profile tools run --rm migrate

echo "==> Starting the app"
docker compose up -d app

echo "==> Waiting for health"
for i in $(seq 1 30); do
  if wget -qO- "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then
    echo "$TAG" > .last_tag
    docker image prune -f >/dev/null
    echo "==> Healthy. Deployed $TAG"
    exit 0
  fi
  sleep 2
done

echo "!! $TAG did not become healthy. Logs:"; docker compose logs --tail=60 app || true
if [ -n "$PREV" ]; then
  echo "==> Rolling back the app to $PREV (migrations are NOT reverted; keep them backwards compatible)"
  IMAGE_TAG="$PREV" docker compose up -d app
fi
exit 1
