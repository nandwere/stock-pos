# M-Pesa agent float: setup

1. Apply the migration:   npx prisma migrate deploy   (or `migrate dev`), then `npx prisma generate`
2. Register permissions:  npx tsx prisma/seed/sync-permissions.ts
   - float.record  (manager, cashier): open/close float, record transactions
   - float.view    (manager): history
   - float.manage  (manager): void transactions
3. Plan: the page and API need the plan feature "shifts" (Shift Management).
4. Use: sidebar > Operations > M-Pesa Float.

Notes
- One OPEN float session per store (enforced by a partial unique index in the migration).
- Expected cash = opening cash + POS cash payments for the store since opening + agent cash movements.
  Cash expenses from the Expenses module are NOT included (they carry no store); record them as "Other cash out".
- Prisma cannot express the partial index; if `migrate dev` proposes dropping "FloatSession_one_open_per_store", remove that line from the generated migration.
