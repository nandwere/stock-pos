// POST /api/float/sessions/:id/close  { closingCash, closingFloat, notes }
// Compares the counted drawer and the M-Pesa app balance with what the transactions say they should be.
import { withAudit } from '@/lib/audit.server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleError, HttpError } from '@/lib/api-guard';
import { requireFloatActor, findAccessibleSession, loadSessionSummary, cashSalesBetween, cashExpensesBetween, stkCollectedBetween } from '@/lib/float.server';
import { expectedBalances, round2, totalsFor, variance, type AgentTxnType } from '@/lib/float';

const money = (v: unknown, label: string) => {
  const n = Number(v);
  if (v === '' || v == null || !Number.isFinite(n) || n < 0) throw new HttpError(400, `${label} must be zero or more.`);
  return round2(n);
};

async function __POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const a = await requireFloatActor(['float.record']);
    const { id } = await params;
    const b = await req.json();
    const found = await findAccessibleSession(a, id);
    if (found.status !== 'OPEN') throw new HttpError(409, 'This float session is already closed.');

    const closingCash = money(b.closingCash, 'Closing cash');
    const closingFloat = money(b.closingFloat, 'Closing float');
    const notes = typeof b.notes === 'string' ? b.notes.trim() : '';

    const closedAt = new Date();
    const result = await prisma.$transaction(async tx => {
      const s = await tx.floatSession.findFirstOrThrow({
        where: { id, merchantId: a.merchantId },
        include: { transactions: { select: { type: true, amount: true, voidedAt: true } } },
      });
      const totals = totalsFor(s.transactions.map(t => ({ type: t.type as AgentTxnType, amount: Number(t.amount), voidedAt: t.voidedAt })));
      const cashSales = await cashSalesBetween({ merchantId: a.merchantId, storeId: s.storeId, from: s.openedAt, to: closedAt });
      const range = { merchantId: a.merchantId, storeId: s.storeId, from: s.openedAt, to: closedAt };
      const cashExpenses = await cashExpensesBetween(range);
      const stkCollected = (await stkCollectedBetween(range)).claimed;
      const exp = expectedBalances({ openingCash: Number(s.openingCash), openingFloat: Number(s.openingFloat), cashSales, totals, cashExpenses });
      const cashVariance = variance(closingCash, exp.expectedCash);
      const floatVariance = variance(closingFloat, exp.expectedFloat);

      if ((cashVariance !== 0 || floatVariance !== 0) && notes.length < 3) {
        throw new HttpError(400, 'There is a difference against the expected balances. Add a note explaining it before closing.');
      }

      // status guard makes a double-submit close only once
      const done = await tx.floatSession.updateMany({
        where: { id, merchantId: a.merchantId, status: 'OPEN' },
        data: {
          status: 'CLOSED', closedAt, closedById: a.userId, closingCash, closingFloat,
          cashSales, cashExpenses, stkCollected, expectedCash: exp.expectedCash, expectedFloat: exp.expectedFloat, cashVariance, floatVariance,
          notes: notes || null,
        },
      });
      if (done.count === 0) throw new HttpError(409, 'This float session is already closed.');
      return { cashVariance, floatVariance };
    });

    return NextResponse.json({ ...result, summary: await loadSessionSummary(a.merchantId, id) });
  } catch (e) { return handleError(e); }
}

export const POST = withAudit(__POST);
