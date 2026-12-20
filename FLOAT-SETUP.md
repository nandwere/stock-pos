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

## Expenses and STK Push (added Dec 2026)
- Expected cash = opening cash + POS cash sales + agent cash movements **− cash expenses paid from this store's till**.
  A cash expense is taken off when it is marked **Paid** with method CASH and a store (the pay dialog asks "Paid from which till?").
  Do NOT also key it in as "Other cash out" or it is counted twice. Expenses paid before this change have no store and are not subtracted.
- M-Pesa STK Push receipts are shown beside the balances but are not part of expected cash or float: they are paid to the paybill/till.
  A warning shows paid prompts that were never recorded as a sale.
- Apply the migration `20261220090000_stk_push_and_expense_store`, then `npx prisma generate`.
