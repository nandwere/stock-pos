# Deploying

## One-time server setup (Ubuntu/Debian, Docker + the existing host Postgres)
1. Install Docker Engine + the compose plugin. Create a deploy user in the `docker` group and add the GitHub Actions public key to its `~/.ssh/authorized_keys`.
2. `sudo mkdir -p /opt/stock-pos && sudo chown deploy: /opt/stock-pos`, then create `/opt/stock-pos/.env` from `.env.example` (`chmod 600`).
3. Postgres on the host: create the role and database, and use `localhost` in `DATABASE_URL` (the container uses host networking, so no `pg_hba.conf` change is needed):
   `sudo -u postgres psql -c "CREATE ROLE stockpos LOGIN PASSWORD '...'" -c "CREATE DATABASE stockpos OWNER stockpos"`
   The role needs to own the database (migrations create types and tables). Install `postgresql-client` on the host so `deploy.sh` can take a `pg_dump` before each migration.
4. Reverse proxy: point nginx/Caddy at `127.0.0.1:3000` and terminate https there (Safaricom's STK callback needs a public https URL).
5. Stop the old PM2 process (`pm2 delete stock-pos`) so port 3000 is free. `ecosystem.config.js` is no longer used.
6. First data load only: `docker compose --profile tools run --rm migrate` creates the schema; seed separately if you need to (`prisma/seed.ts`).

## GitHub settings
Repository secrets: `SSH_HOST`, `SSH_USER`, `SSH_KEY` (private key), `SSH_KNOWN_HOSTS` (output of `ssh-keyscan -p PORT host`), optional `SSH_PORT`.
Repository variables: optional `APP_DIR` (default `/opt/stock-pos`), `NEXT_PUBLIC_API_URL` if you use it.
Create an environment named `production` (Settings > Environments); add required reviewers there for a manual approval step.
The package `ghcr.io/<owner>/stock-pos-system` is private by default; the workflow logs the server in with the run's token for the pull.

## Flow
- Pull request / branch push: CI (prisma validate, migrations on a throwaway Postgres, schema-vs-migrations drift check, `tsc`, lint, build).
- Push to `main`: CI, then build and push `:<sha>` and `:<sha>-migrate` to GHCR, then on the server: pg_dump, `prisma migrate deploy`, restart, wait for `/api/health`, roll the app back if it never goes healthy.
- Redeploy / roll back by hand: Actions > Deploy > Run workflow with a commit SHA, or on the server `IMAGE=... ./deploy.sh <sha>`.

## Things to know
- Migrations are not reverted on rollback; write them so the previous app version still works (add columns/tables first, drop later).
- Run a single app instance: it hosts the daily reminder scheduler (`ENABLE_SCHEDULER`).
- Logs: `docker compose logs -f app`.
