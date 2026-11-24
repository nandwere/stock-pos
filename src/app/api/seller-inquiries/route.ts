import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getActor } from '@/lib/auth';

// GET /api/seller-inquiries?status=NEW|CONTACTED|ACCEPTED|DECLINED|all — this merchant's "Sell with us" applications
export async function GET(request: NextRequest) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!actor.can('suppliers.manage')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const status = new URL(request.url).searchParams.get('status');
  const where: Prisma.SellerInquiryWhereInput = { merchantId: actor.merchantId };
  if (status === 'NEW' || status === 'CONTACTED' || status === 'ACCEPTED' || status === 'DECLINED') where.status = status;

  const [rows, counts] = await Promise.all([
    prisma.sellerInquiry.findMany({ where, orderBy: { createdAt: 'desc' }, take: 300, include: { supplier: { select: { id: true, name: true } } } }),
    prisma.sellerInquiry.groupBy({ by: ['status'], where: { merchantId: actor.merchantId }, _count: true }),
  ]);

  return NextResponse.json({
    data: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() })),
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count])),
  });
}
