// app/api/customers/[id]/history/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession, handleError } from '@/lib/api-guard';
import { requireFeature } from '@/lib/plan-guard';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await requireSession('loyalty.manage');
    await requireFeature(s.merchantId, 'loyalty');
    const { id } = await params;

    const customer = await prisma.customer.findFirst({
      where: { id, merchantId: s.merchantId },
      select: { id: true, name: true, phone: true, loyaltyPoints: true, lifetimePoints: true },
    });
    if (!customer) return NextResponse.json({ error: 'Customer not found' }, { status: 404 });

    const txns = await prisma.loyaltyTransaction.findMany({
      where: { customerId: id, merchantId: s.merchantId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { id: true, type: true, points: true, balanceAfter: true, saleId: true, note: true, createdAt: true },
    });

    const saleIds = [...new Set(txns.map(t => t.saleId).filter((x): x is string => !!x))];
    const sales = saleIds.length
      ? await prisma.sale.findMany({ where: { id: { in: saleIds }, merchantId: s.merchantId }, select: { id: true, saleNumber: true } })
      : [];
    const saleNo = new Map(sales.map(x => [x.id, x.saleNumber]));

    return NextResponse.json({
      customer,
      transactions: txns.map(t => ({ ...t, saleNumber: t.saleId ? saleNo.get(t.saleId) ?? null : null })),
    });
  } catch (e) { return handleError(e); }
}