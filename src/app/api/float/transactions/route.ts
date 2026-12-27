// GET  /api/float/transactions → filterable, paginated list for a day or date range
//      ?storeId=&from=&to=&type=&userId=&status=active|voided&q=&page=&pageSize=
//      Without float.view (attendants) the dates are locked to today.
// POST /api/float/transactions → record a deposit, withdrawal, float purchase, bank movement, …
import { withAudit } from '@/lib/audit.server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleError, HttpError } from '@/lib/api-guard';
import { requireFloatActor, floatStoreId, loadSessionSummary } from '@/lib/float.server';
import { isAgentTxnType, totalsFor, TXN_EFFECT, NEEDS_PHONE, round2, type AgentTxnType } from '@/lib/float';
import { addDays, isYmd, todayIn, zonedDayStart } from '@/lib/reports/dates';

export async function GET(req: Request) {
  try {
    const a = await requireFloatActor(['float.record', 'float.view']);
    const sp = new URL(req.url).searchParams;
    const storeId = await floatStoreId(a, sp.get('storeId'));

    const merchant = await prisma.merchant.findUnique({ where: { id: a.merchantId }, select: { timezone: true } });
    const tz = merchant?.timezone || 'Africa/Nairobi';
    const today = todayIn(tz);
    let from = sp.get('from') || today;
    let to = sp.get('to') || from;
    if (!a.canView) from = to = today;
    if (!isYmd(from) || !isYmd(to)) throw new HttpError(400, 'Dates must be YYYY-MM-DD.');
    if (from > to) throw new HttpError(400, 'The "from" date must be on or before the "to" date.');

    // everything in this store and period; the attendant dropdown is built from this
    const period = {
      merchantId: a.merchantId, storeId,
      createdAt: { gte: zonedDayStart(from, tz), lt: zonedDayStart(addDays(to, 1), tz) },
    };
    const type = sp.get('type');
    const userId = sp.get('userId');
    const status = sp.get('status');
    const q = sp.get('q')?.trim();
    const where = {
      ...period,
      ...(isAgentTxnType(type) && { type }),
      ...(userId && { userId }),
      ...(status === 'active' && { voidedAt: null }),
      ...(status === 'voided' && { voidedAt: { not: null } }),
      ...(q && {
        OR: (['reference', 'customerPhone', 'notes'] as const).map(f => ({ [f]: { contains: q, mode: 'insensitive' as const } })),
      }),
    };

    const pageSize = Math.min(Math.max(Math.trunc(Number(sp.get('pageSize'))) || 25, 1), 100);
    const total = await prisma.agentTransaction.count({ where });
    const pages = Math.max(Math.ceil(total / pageSize), 1);
    const page = Math.min(Math.max(Math.trunc(Number(sp.get('page'))) || 1, 1), pages);

    const [rows, sums, users] = await Promise.all([
      prisma.agentTransaction.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { user: { select: { id: true, name: true } } },
      }),
      // totals cover every matching row (not just this page) and never count voided ones
      prisma.agentTransaction.groupBy({ by: ['type'], where: { AND: [where, { voidedAt: null }] }, _sum: { amount: true } }),
      prisma.user.findMany({
        where: { id: { in: (await prisma.agentTransaction.groupBy({ by: ['userId'], where: period })).map(r => r.userId) } },
        select: { id: true, name: true }, orderBy: { name: 'asc' },
      }),
    ]);
    const totals = totalsFor(sums.map(s => ({ type: s.type as AgentTxnType, amount: Number(s._sum.amount ?? 0) })));

    return NextResponse.json({
      transactions: rows, total, page, pages, pageSize, users, from, to, tz, canView: a.canView,
      totals: { deposits: totals.deposits, withdrawals: totals.withdrawals, commission: totals.commission, cashDelta: totals.cashDelta, floatDelta: totals.floatDelta },
    });
  } catch (e) { return handleError(e); }
}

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
