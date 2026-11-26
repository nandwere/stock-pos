// src/lib/stock-history.ts
import { Prisma, StockMovementType } from '@prisma/client';

type Tx = Prisma.TransactionClient;

export class InsufficientStockError extends Error {
  constructor(public productName: string, public available: number, public requested: number) {
    super(`Insufficient stock for ${productName}. Available: ${available}, Requested: ${requested}`);
    this.name = 'InsufficientStockError';
  }
}

/** For callers with no store context (storefront order delivery, crons, imports). */
export async function getDefaultStoreId(tx: Tx, merchantId: string) {
  const s = await tx.store.findFirst({ where: { merchantId, isDefault: true }, select: { id: true } });
  if (!s) throw new Error('This merchant has no main store. Run the stores backfill.');
  return s.id;
}

interface StockChangeArgs {
  merchantId: string;
  productId: string;
  storeId: string;                              // NEW: which store's shelf this change hits
  userId?: string | null;
  type: StockMovementType;
  change: number | string | Prisma.Decimal;    // signed: negative removes stock
  referenceType?: string;
  referenceId?: string;
  note?: string;
  allowNegative?: boolean;                      // default false
}

/**
 * The ONLY place stock should be mutated. Moves the store's quantity (StoreStock), keeps the merchant-wide
 * Product.currentStock equal to the sum across stores, and writes the ledger row, all in the caller's transaction.
 * Returns the store's new balance. Throw out of the transaction to roll everything back.
 */
export async function applyStockChange(tx: Tx, a: StockChangeArgs) {
  const delta = new Prisma.Decimal(a.change);
  const key = { storeId_productId: { storeId: a.storeId, productId: a.productId } };

  const store = await tx.store.findFirst({ where: { id: a.storeId, merchantId: a.merchantId }, select: { id: true } });
  if (!store) throw new Error(`Store ${a.storeId} not found`);

  // 1. Per-store quantity
  if (delta.isNegative() && !a.allowNegative) {
    const r = await tx.storeStock.updateMany({
      where: { storeId: a.storeId, productId: a.productId, quantity: { gte: delta.abs() } },  // atomic anti-oversell guard
      data: { quantity: { decrement: delta.abs() } },
    });
    if (r.count === 0) {
      const [p, row] = await Promise.all([
        tx.product.findFirst({ where: { id: a.productId, merchantId: a.merchantId }, select: { name: true } }),
        tx.storeStock.findUnique({ where: key, select: { quantity: true } }),
      ]);
      if (!p) throw new Error(`Product ${a.productId} not found`);
      throw new InsufficientStockError(p.name, Number(row?.quantity ?? 0), delta.abs().toNumber());
    }
  } else {
    await tx.storeStock.upsert({
      where: key,
      create: { storeId: a.storeId, productId: a.productId, quantity: delta },
      update: { quantity: { increment: delta } },
    });
  }

  // 2. Merchant-wide total, so existing reports/alerts/storefront that read Product.currentStock keep working.
  //    Also the product-ownership check: a foreign productId matches nothing and rolls the whole transaction back.
  const total = await tx.product.updateMany({
    where: { id: a.productId, merchantId: a.merchantId },
    data: { currentStock: { increment: delta } },
  });
  if (total.count === 0) throw new Error(`Product ${a.productId} not found`);

  // 3. Ledger (before/after are per-store)
  const { quantity } = await tx.storeStock.findUniqueOrThrow({ where: key, select: { quantity: true } });
  await tx.stockMovement.create({
    data: {
      merchantId: a.merchantId,
      storeId: a.storeId,
      productId: a.productId,
      userId: a.userId ?? null,
      type: a.type,
      quantityChange: delta,
      stockBefore: quantity.minus(delta),
      stockAfter: quantity,
      referenceType: a.referenceType,
      referenceId: a.referenceId,
      note: a.note,
    },
  });

  return quantity;
}

interface PriceSnapshot {
  costPrice: Prisma.Decimal | number | string | null;
  sellingPrice: Prisma.Decimal | number | string | null;
}

/** Writes a PriceHistory row only if cost or selling price actually changed. */
export async function recordPriceChange(
  tx: Tx,
  a: {
    merchantId: string;
    productId: string;
    userId?: string | null;
    before: PriceSnapshot | null; // null = initial price on create
    after: { costPrice: Prisma.Decimal | number | string; sellingPrice: Prisma.Decimal | number | string };
    reason?: string;
  }
) {
  const newCost = new Prisma.Decimal(a.after.costPrice);
  const newSell = new Prisma.Decimal(a.after.sellingPrice);
  const oldCost = a.before?.costPrice != null ? new Prisma.Decimal(a.before.costPrice) : null;
  const oldSell = a.before?.sellingPrice != null ? new Prisma.Decimal(a.before.sellingPrice) : null;

  if (a.before && oldCost?.equals(newCost) && oldSell?.equals(newSell)) return null;

  return tx.priceHistory.create({
    data: {
      merchantId: a.merchantId,
      productId: a.productId,
      userId: a.userId ?? null,
      oldCostPrice: oldCost,
      newCostPrice: newCost,
      oldSellingPrice: oldSell,
      newSellingPrice: newSell,
      reason: a.reason,
    },
  });
}