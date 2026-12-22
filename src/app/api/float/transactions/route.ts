// POST /api/float/transactions → record a deposit, withdrawal, float purchase, bank movement, …
import { withAudit } from '@/lib/audit.server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleError, HttpError } from '@/lib/api-guard';
import { requireFloatActor, floatStoreId, loadSessionSummary } from '@/lib/float.server';
import { isAgentTxnType, TXN_EFFECT, NEEDS_PHONE, round2 } from '@/lib/float';

async function __POST(req: Request) {
  try {
    const a = await requireFloatActor(['float.record']);
    const b = await req.json();

    if (!isAgentTxnType(b.type)) throw new HttpError(400, 'Choose a valid transaction type.');
    const amount = round2(Number(b.amount));
    if (!Number.isFinite(amount) || amount <= 0) throw new HttpError(400, 'Amount must be more than zero.');
    if (amount > 10_000_000) throw new HttpError(400, 'That amount looks too large.');

    const storeId = await floatStoreId(a, b.storeId);
    const open = await prisma.floatSession.findFirst({ where: { merchantId: a.merchantId, storeId, status: 'OPEN' }, select: { id: true } });
    if (!open) throw new HttpError(409, 'Open the float for this store before recording transactions.');

    const reference = typeof b.reference === 'string' && b.reference.trim() ? b.reference.trim().toUpperCase() : null;
    const phone = NEEDS_PHONE.includes(b.type) && typeof b.customerPhone === 'string' && b.customerPhone.trim() ? b.customerPhone.trim() : null;
    const notes = typeof b.notes === 'string' && b.notes.trim() ? b.notes.trim() : null;
    if ((b.type === 'OTHER_CASH_IN' || b.type === 'OTHER_CASH_OUT') && !notes) {
      throw new HttpError(400, 'Say what this cash was for.');
    }

    // Don't let the till go negative unless the attendant confirms it (b.force)
    const e = TXN_EFFECT[b.type as keyof typeof TXN_EFFECT];
    if (!b.force && (e.cash < 0 || e.float < 0)) {
      const live = await loadSessionSummary(a.merchantId, open.id);
      if (live) {
        if (e.float < 0 && live.expectedFloat < amount) {
          return NextResponse.json({ error: `Not enough float: the app expects ${live.expectedFloat.toLocaleString()} available.`, code: 'INSUFFICIENT_FLOAT' }, { status: 409 });
        }
        if (e.cash < 0 && live.expectedCash < amount) {
          return NextResponse.json({ error: `Not enough cash: the drawer should hold ${live.expectedCash.toLocaleString()}.`, code: 'INSUFFICIENT_CASH' }, { status: 409 });
        }
      }
    }

    try {
      const txn = await prisma.agentTransaction.create({
        data: {
          merchantId: a.merchantId, storeId, sessionId: open.id, userId: a.userId,
          type: b.type, amount, reference, customerPhone: phone, notes,
        },
      });
      return NextResponse.json({ transaction: txn }, { status: 201 });
    } catch (err: any) {
      if (err?.code === 'P2002') throw new HttpError(409, 'That reference code has already been recorded.');
      throw err;
    }
  } catch (e) { return handleError(e); }
}

export const POST = withAudit(__POST);
