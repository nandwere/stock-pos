import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireSession, handleError } from '@/lib/api-guard';
import { requireFeature } from '@/lib/plan-guard';

export async function GET(req: Request) {
  try {
    const s = await requireSession('loyalty.manage');
    await requireFeature(s.merchantId, 'loyalty');

    const q = new URL(req.url).searchParams.get('q')?.trim() ?? '';
    const digits = q.replace(/\D/g, '');
    const or: Prisma.CustomerWhereInput[] = [];
    if (q) or.push({ name: { contains: q, mode: 'insensitive' } });
    if (digits) or.push({ phone: { contains: digits } });

    const where: Prisma.CustomerWhereInput = { merchantId: s.merchantId, ...(or.length && { OR: or }) };

    const [customers, totals, withPoints, program] = await Promise.all([
      prisma.customer.findMany({
        where, take: 50,
        orderBy: [{ loyaltyPoints: 'desc' }, { name: 'asc' }],
        select: { id: true, name: true, phone: true, loyaltyPoints: true, lifetimePoints: true },
      }),
      prisma.customer.aggregate({ where: { merchantId: s.merchantId }, _sum: { loyaltyPoints: true }, _count: true }),
      prisma.customer.count({ where: { merchantId: s.merchantId, loyaltyPoints: { gt: 0 } } }),
      prisma.loyaltyProgram.findUnique({ where: { merchantId: s.merchantId } }),
    ]);

    const outstanding = totals._sum.loyaltyPoints ?? 0;
    return NextResponse.json({
      customers,
      summary: {
        totalCustomers: totals._count, customersWithPoints: withPoints, outstandingPoints: outstanding,
        liability: outstanding * Number(program?.pointValue ?? 1),   // KES owed if every point were redeemed
      },
    });
  } catch (e) { return handleError(e); }
}