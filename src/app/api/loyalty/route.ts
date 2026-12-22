import { withAudit } from '@/lib/audit.server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession, handleError, HttpError } from '@/lib/api-guard';
import { requireFeature } from '@/lib/plan-guard';

export async function GET() {
  try {
    const s = await requireSession('loyalty.manage');
    await requireFeature(s.merchantId, 'loyalty');
    const program = await prisma.loyaltyProgram.upsert({
      where: { merchantId: s.merchantId }, create: { merchantId: s.merchantId }, update: {},
    });
    return NextResponse.json({ ...program, pointValue: Number(program.pointValue) });
  } catch (e) { return handleError(e); }
}

async function __PUT(req: Request) {
  try {
    const s = await requireSession('loyalty.manage');
    await requireFeature(s.merchantId, 'loyalty');
    const b = await req.json();

    const spendPerPoint = Number(b.spendPerPoint), pointValue = Number(b.pointValue);
    const minRedeemPoints = Number(b.minRedeemPoints), maxRedeemPercent = Number(b.maxRedeemPercent);
    if (!Number.isInteger(spendPerPoint) || spendPerPoint < 1) throw new HttpError(400, 'Spend per point must be a whole number of at least 1.');
    if (!(pointValue > 0) || pointValue > 1000) throw new HttpError(400, 'Point value must be greater than 0.');
    if (!Number.isInteger(minRedeemPoints) || minRedeemPoints < 0) throw new HttpError(400, 'Minimum redeem points must be 0 or more.');
    if (!Number.isInteger(maxRedeemPercent) || maxRedeemPercent < 1 || maxRedeemPercent > 100) throw new HttpError(400, 'Max redeem % must be between 1 and 100.');

    const data = { isEnabled: !!b.isEnabled, spendPerPoint, pointValue, minRedeemPoints, maxRedeemPercent };
    const p = await prisma.loyaltyProgram.upsert({
      where: { merchantId: s.merchantId }, create: { merchantId: s.merchantId, ...data }, update: data,
    });
    return NextResponse.json({ ...p, pointValue: Number(p.pointValue) });
  } catch (e) { return handleError(e); }
}

export const PUT = withAudit(__PUT);
