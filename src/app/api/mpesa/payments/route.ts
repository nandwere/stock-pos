// GET /api/mpesa/payments — every STK prompt for this business, newest first, with totals.
//   ?status= &purpose= &q=phone|receipt|ref &from=ISO &to=ISO &limit=50 &cursor=<id>
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession, handleError } from '@/lib/api-guard';

export async function GET(request: NextRequest) {
  try {
    const s = await requireSession('reports.view');
    const sp = request.nextUrl.searchParams;
    const limit = Math.min(Math.max(Number(sp.get('limit')) || 50, 1), 200);

    const base: any = { merchantId: s.merchantId };
    if (sp.get('purpose')) base.purpose = sp.get('purpose');
    const from = sp.get('from'), to = sp.get('to');
    if (from || to) base.createdAt = { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) };
    const q = sp.get('q')?.trim();
    if (q) base.OR = [
      { phone: { contains: q.replace(/\D/g, '') || q } },
      { mpesaReceipt: { contains: q, mode: 'insensitive' } },
      { accountRef: { contains: q, mode: 'insensitive' } },
    ];
    const where = sp.get('status') ? { ...base, status: sp.get('status') } : base;

    const cursor = sp.get('cursor');
    const rows = await prisma.stkPayment.findMany({
      where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;

    const userIds = [...new Set(page.map(r => r.userId).filter(Boolean))] as string[];
    const storeIds = [...new Set(page.map(r => r.storeId).filter(Boolean))] as string[];
    const [users, stores, grouped] = await Promise.all([
      userIds.length ? prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } }) : [],
      storeIds.length ? prisma.store.findMany({ where: { id: { in: storeIds } }, select: { id: true, name: true } }) : [],
      cursor ? null : prisma.stkPayment.groupBy({ by: ['status'], where: base, _count: { _all: true }, _sum: { amount: true } }),
    ]);
    const uName = new Map(users.map(u => [u.id, u.name]));
    const sName = new Map(stores.map(x => [x.id, x.name]));

    return NextResponse.json({
      payments: page.map(r => ({
        id: r.id, createdAt: r.createdAt, completedAt: r.completedAt, purpose: r.purpose, status: r.status,
        amount: r.amount, phone: r.phone, accountRef: r.accountRef, receipt: r.mpesaReceipt,
        resultCode: r.resultCode, resultDesc: r.resultDesc,
        startedBy: r.userId ? uName.get(r.userId) ?? null : null,
        store: r.storeId ? sName.get(r.storeId) ?? null : null,
        recorded: Boolean(r.claimedAt || r.saleId),
      })),
      nextCursor: hasMore ? page[page.length - 1].id : null,
      summary: grouped && Object.fromEntries(grouped.map(g => [g.status, { count: g._count._all, amount: g._sum.amount ?? 0 }])),
    });
  } catch (e) { return handleError(e); }
}
