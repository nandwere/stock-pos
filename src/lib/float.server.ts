// src/lib/float.server.ts — loads a float session and works out its live position.
import { prisma } from '@/lib/prisma';
import { expectedBalances, totalsFor, round2, type AgentTxnType } from '@/lib/float';

/** Cash taken at the POS for this store between two moments (sales paid in cash + cash credit deposits/repayments). */
export async function cashSalesBetween(p: { merchantId: string; storeId: string; from: Date; to: Date }) {
  const agg = await prisma.salePayment.aggregate({
    where: {
      merchantId: p.merchantId,
      method: 'CASH',
      createdAt: { gte: p.from, lte: p.to },
      sale: { storeId: p.storeId },
    },
    _sum: { amount: true },
  });
  return round2(Number(agg._sum.amount ?? 0));
}

/** Everything the screen needs about one session: transactions, totals and the expected balances. */
export async function loadSessionSummary(merchantId: string, sessionId: string) {
  const session = await prisma.floatSession.findFirst({
    where: { id: sessionId, merchantId },
    include: {
      store: { select: { id: true, name: true } },
      openedBy: { select: { id: true, name: true } },
      closedBy: { select: { id: true, name: true } },
      transactions: {
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, name: true } },
          voidedBy: { select: { id: true, name: true } },
        },
      },
    },
  });
  if (!session) return null;

  const totals = totalsFor(session.transactions.map(t => ({ type: t.type as AgentTxnType, amount: Number(t.amount), voidedAt: t.voidedAt })));
  const closed = session.status === 'CLOSED';
  const cashSales = closed && session.cashSales != null
    ? Number(session.cashSales)
    : await cashSalesBetween({ merchantId, storeId: session.storeId, from: session.openedAt, to: session.closedAt ?? new Date() });

  const live = expectedBalances({
    openingCash: Number(session.openingCash), openingFloat: Number(session.openingFloat), cashSales, totals,
  });

  // per-attendant volumes (shared float: who handled what)
  const byUser = new Map<string, { userId: string; name: string; count: number; deposits: number; withdrawals: number }>();
  for (const t of session.transactions) {
    if (t.voidedAt) continue;
    const row = byUser.get(t.userId) ?? { userId: t.userId, name: t.user.name, count: 0, deposits: 0, withdrawals: 0 };
    row.count++;
    if (t.type === 'DEPOSIT') row.deposits += Number(t.amount);
    if (t.type === 'WITHDRAWAL') row.withdrawals += Number(t.amount);
    byUser.set(t.userId, row);
  }

  return {
    session,
    totals,
    cashSales,
    expectedCash: closed && session.expectedCash != null ? Number(session.expectedCash) : live.expectedCash,
    expectedFloat: closed && session.expectedFloat != null ? Number(session.expectedFloat) : live.expectedFloat,
    attendants: [...byUser.values()].map(r => ({ ...r, deposits: round2(r.deposits), withdrawals: round2(r.withdrawals) })),
  };
}

// ── Access helpers ─────────────────────────────────────────────────
import { getActor } from '@/lib/auth';
import { HttpError } from '@/lib/api-guard';
import { requireFeature } from '@/lib/plan-gate';
import { resolveStoreId, StoreAccessError } from '@/lib/store-access';

export interface FloatActor {
  userId: string; merchantId: string; isAdmin: boolean;
  canRecord: boolean; canView: boolean; canManage: boolean;
}

/** Signed-in user holding at least one of `anyOf`, on a plan that includes Shift Management. */
export async function requireFloatActor(anyOf: ('float.record' | 'float.view' | 'float.manage')[]): Promise<FloatActor> {
  const actor = await getActor();
  if (!actor) throw new HttpError(401, 'Unauthorized');
  if (!anyOf.some(p => actor.can(p))) throw new HttpError(403, 'You do not have permission to do that.');
  if (!actor.isSuperAdmin) await requireFeature(actor.merchantId, 'shifts');
  return {
    userId: actor.userId, merchantId: actor.merchantId,
    isAdmin: Boolean(actor.isSuperAdmin || actor.role?.isAdmin),
    canRecord: actor.can('float.record'), canView: actor.can('float.view'), canManage: actor.can('float.manage'),
  };
}

/** The store to work in. Non-admins must be assigned to it (resolveStoreId throws a StoreAccessError otherwise). */
export async function floatStoreId(a: FloatActor, requested?: string | null) {
  try {
    return await resolveStoreId({ merchantId: a.merchantId, userId: a.userId, isAdmin: a.isAdmin, requested });
  } catch (e: any) {
    if (e instanceof StoreAccessError) throw new HttpError(e.status, e.message);
    throw e;
  }
}

/** A session the actor may touch: same merchant, and (unless admin) a store they are assigned to. */
export async function findAccessibleSession(a: FloatActor, id: string) {
  const s = await prisma.floatSession.findFirst({ where: { id, merchantId: a.merchantId }, select: { id: true, storeId: true, status: true } });
  if (!s) throw new HttpError(404, 'Float session not found.');
  await floatStoreId(a, s.storeId);
  return s;
}
