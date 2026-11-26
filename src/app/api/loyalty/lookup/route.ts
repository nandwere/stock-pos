// Cashier-facing: any signed-in staff may look up a customer's points at checkout.
// Returns { program: null } when loyalty is locked by plan or switched off, so the POS simply hides the block.
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession, handleError } from '@/lib/api-guard';
import { normalizePhone } from '@/lib/loyalty';
import { getEffectivePlan } from '@/lib/plan-guard';
import { planHasFeature } from '@/lib/plans';

export async function GET(req: Request) {
  try {
    const s = await requireSession();
    const none = NextResponse.json({ program: null, customer: null });

    const plan = await getEffectivePlan(s.merchantId);
    if (!planHasFeature(plan, 'loyalty')) return none;
    const p = await prisma.loyaltyProgram.findUnique({ where: { merchantId: s.merchantId } });
    if (!p?.isEnabled) return none;

    let customer = null;
    const raw = new URL(req.url).searchParams.get('phone');
    if (raw) {
      const phone = normalizePhone(raw);
      if (phone.length >= 11) {
        customer = await prisma.customer.findUnique({
          where: { merchantId_phone: { merchantId: s.merchantId, phone } },
          select: { id: true, name: true, loyaltyPoints: true },
        });
      }
    }
    return NextResponse.json({
      program: {
        spendPerPoint: p.spendPerPoint, pointValue: Number(p.pointValue),
        minRedeemPoints: p.minRedeemPoints, maxRedeemPercent: p.maxRedeemPercent,
      },
      customer,
    });
  } catch (e) { return handleError(e); }
}