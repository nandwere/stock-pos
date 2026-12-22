// app/api/customers/[id]/adjust/route.ts
import { withAudit } from '@/lib/audit.server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession, handleError } from '@/lib/api-guard';
import { requireFeature } from '@/lib/plan-guard';
import { getCurrentUser } from '@/lib/auth';
import { adjustPoints, LoyaltyError } from '@/lib/loyalty';

async function __POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await requireSession('loyalty.manage');   // consider a stricter 'loyalty.adjust' for OWNER/MANAGER
    await requireFeature(s.merchantId, 'loyalty');
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await params;

    const body = await req.json();
    const points = Number(body.points);
    const note = String(body.reason ?? '').trim();

    if (!Number.isInteger(points) || points === 0 || Math.abs(points) > 100_000)
      return NextResponse.json({ error: 'Enter a non-zero whole number of points' }, { status: 400 });
    if (note.length < 3)
      return NextResponse.json({ error: 'A reason is required' }, { status: 400 });

    const txn = await prisma.$transaction(async tx => {
      const c = await tx.customer.findFirst({ where: { id, merchantId: s.merchantId }, select: { id: true } });
      if (!c) return null;
      return adjustPoints(tx, { merchantId: s.merchantId, customerId: id, userId: user.id, points, note });
    });

    if (!txn) return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
    return NextResponse.json({ balance: txn.balanceAfter });
  } catch (e) {
    if (e instanceof LoyaltyError) return NextResponse.json({ error: e.message }, { status: 400 });
    return handleError(e);
  }
}

export const POST = withAudit(__POST);
