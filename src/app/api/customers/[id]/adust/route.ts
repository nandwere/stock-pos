import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession, handleError, HttpError } from '@/lib/api-guard';
import { requireFeature } from '@/lib/plan-guard';
import { adjustPoints } from '@/lib/loyalty';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await requireSession('loyalty.manage');
    await requireFeature(s.merchantId, 'loyalty');
    const { id } = await params;
    const b = await req.json();

    const points = Number(b.points), note = String(b.note ?? '').trim();
    if (!Number.isInteger(points) || points === 0) throw new HttpError(400, 'Enter a whole number of points (negative to remove).');
    if (note.length < 3) throw new HttpError(400, 'A reason is required for manual adjustments.');

    const customer = await prisma.customer.findFirst({ where: { id, merchantId: s.merchantId }, select: { id: true } });
    if (!customer) throw new HttpError(404, 'Customer not found.');

    await prisma.$transaction(tx => adjustPoints(tx, { merchantId: s.merchantId, customerId: id, userId: s.userId, points, note }));
    const updated = await prisma.customer.findUnique({ where: { id }, select: { id: true, loyaltyPoints: true } });
    return NextResponse.json(updated);
  } catch (e) { return handleError(e); }
}