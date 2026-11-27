// src/lib/loyalty.ts — all point maths lives here; routes just call these inside their existing $transaction.
import { Prisma } from '@prisma/client';
type Tx = Prisma.TransactionClient;

export class LoyaltyError extends Error { }

export const normalizePhone = (raw: string) => {
  const d = raw.replace(/\D/g, '');
  if (d.startsWith('254')) return d;
  if (d.startsWith('0')) return '254' + d.slice(1);
  if (d.length === 9) return '254' + d;
  return d;
};

export async function findOrCreateCustomer(tx: Tx, merchantId: string, name: string, rawPhone: string) {
  const phone = normalizePhone(rawPhone);
  return tx.customer.upsert({
    where: { merchantId_phone: { merchantId, phone } },
    create: { merchantId, phone, name },
    update: {},                      // never overwrite a name staff already corrected
  });
}

export const getActiveProgram = async (tx: Tx, merchantId: string) => {
  const p = await tx.loyaltyProgram.findUnique({ where: { merchantId } });
  return p?.isEnabled ? p : null;
};

/** Pure: how much discount do `points` buy on a sale of `saleTotal`? Throws if not allowed. Use BEFORE creating the sale. */
export function quoteRedemption(
  program: { pointValue: Prisma.Decimal; minRedeemPoints: number; maxRedeemPercent: number },
  balance: number, points: number, saleTotal: number,
) {
  if (points <= 0) return 0;
  if (points > balance) throw new LoyaltyError('Not enough points.');
  if (points < program.minRedeemPoints) throw new LoyaltyError(`Minimum redemption is ${program.minRedeemPoints} points.`);
  const discount = points * Number(program.pointValue);
  const cap = saleTotal * program.maxRedeemPercent / 100;
  if (discount > cap) throw new LoyaltyError(`Points can cover at most ${program.maxRedeemPercent}% of a sale.`);
  return discount;
}

async function post(tx: Tx, a: {
  merchantId: string; customerId: string; saleId?: string; userId?: string;
  type: 'EARN' | 'REDEEM' | 'EARN_REVERSAL' | 'REDEEM_REFUND' | 'ADJUST'; points: number; note?: string;
}) {
  if (a.points === 0) return null;
  if (a.saleId) {   // idempotent: never post the same type twice for a sale
    const dup = await tx.loyaltyTransaction.findFirst({ where: { saleId: a.saleId, type: a.type } });
    if (dup) return null;
  }
  // Atomic balance change; a REDEEM can never overdraw even under concurrent sales.
  if (a.points < 0) {
    const ok = await tx.customer.updateMany({
      where: { id: a.customerId, merchantId: a.merchantId, loyaltyPoints: { gte: -a.points } },
      data: { loyaltyPoints: { increment: a.points } },
    });
    if (ok.count === 0 && (a.type === 'REDEEM' || a.type === 'ADJUST')) throw new LoyaltyError('Not enough points.');
    if (ok.count === 0) {   // reversal/adjust bigger than balance: floor at zero rather than fail a return
      await tx.customer.update({ where: { id: a.customerId }, data: { loyaltyPoints: 0 } });
    }
  } else {
    await tx.customer.update({
      where: { id: a.customerId },
      data: { loyaltyPoints: { increment: a.points }, ...(a.type === 'EARN' && { lifetimePoints: { increment: a.points } }) },
    });
  }
  const { loyaltyPoints } = await tx.customer.findUniqueOrThrow({ where: { id: a.customerId }, select: { loyaltyPoints: true } });
  // in post(), replace the last line
  return tx.loyaltyTransaction.create({
    data: {
      merchantId: a.merchantId,
      customerId: a.customerId,
      saleId: a.saleId,
      userId: a.userId,
      type: a.type,
      points: a.points,
      note: a.note,
      balanceAfter: loyaltyPoints,
    },
  });
}

/** After the sale row exists. For non-credit sales call at checkout; for CREDIT sales call from the repay route when settledAt is set. */
export async function earnPoints(tx: Tx, p: { merchantId: string; customerId: string; saleId: string; userId?: string; amount: number }) {
  const program = await getActiveProgram(tx, p.merchantId);
  if (!program) return null;
  const { amount, ...rest } = p;
  return post(tx, { ...rest, type: 'EARN', points: Math.floor(amount / program.spendPerPoint) });
}

export const redeemPoints = (tx: Tx, p: { merchantId: string; customerId: string; saleId: string; userId?: string; points: number }) =>
  post(tx, { ...p, type: 'REDEEM', points: -p.points });

/** Void / full return: take back earned points, refund redeemed ones. */
export async function reverseSalePoints(tx: Tx, merchantId: string, saleId: string, userId?: string) {
  const txns = await tx.loyaltyTransaction.findMany({ where: { merchantId, saleId, type: { in: ['EARN', 'REDEEM'] } } });
  for (const t of txns) {
    await post(tx, {
      merchantId, customerId: t.customerId, saleId, userId,
      type: t.type === 'EARN' ? 'EARN_REVERSAL' : 'REDEEM_REFUND', points: -t.points,
      note: 'Sale voided/returned',
    });
  }
}

export const adjustPoints = (tx: Tx, p: { merchantId: string; customerId: string; userId: string; points: number; note: string }) =>
  post(tx, { ...p, type: 'ADJUST' });