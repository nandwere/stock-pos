// src/lib/plan-gate.ts — NEW file. Your existing plan-guard.ts (guardFeature / guardLimit) is untouched.
// Used by the stores + loyalty routes. Self-contained: no dependency on lib/plans.
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export type LimitKey = 'products' | 'users' | 'stores';
export const planHasFeature = (plan: { features: string[] }, f: string) => plan.features.includes(f);

export class PlanError extends Error {
  constructor(public code: 'FEATURE_LOCKED' | 'LIMIT_REACHED', message: string, public meta: Record<string, unknown> = {}) { super(message); }
}

/** The plan that applies right now. An expired paid plan falls back to the default plan. */
export async function getEffectivePlan(merchantId: string) {
  const m = await prisma.merchant.findUnique({ where: { id: merchantId }, select: { planExpiresAt: true, planConfig: true } });
  if (!m) throw new Error('Merchant not found');
  if (m.planExpiresAt && m.planExpiresAt < new Date()) {
    const fallback = await prisma.plan.findFirst({ where: { isDefault: true } });
    if (fallback) return fallback;
  }
  return m.planConfig;
}

async function cheapestPlanWith(feature: string) {
  const plans = await prisma.plan.findMany({ where: { isActive: true, isPublic: true }, orderBy: { sortOrder: 'asc' } });
  return plans.find(p => planHasFeature(p, feature));
}

export async function requireFeature(merchantId: string, feature: string) {
  const plan = await getEffectivePlan(merchantId);
  if (planHasFeature(plan, feature)) return;
  const upgrade = await cheapestPlanWith(feature);
  throw new PlanError('FEATURE_LOCKED',
    `Not available on the ${plan.name} plan.` + (upgrade ? ` Upgrade to ${upgrade.name}.` : ''),
    { feature, currentPlan: plan.key, requiredPlan: upgrade?.key });
}

/** Call BEFORE creating. `adding` = how many you're about to create. */
export async function requireCapacity(merchantId: string, limit: LimitKey, adding = 1) {
  const plan = await getEffectivePlan(merchantId);
  const max = { products: plan.maxProducts, users: plan.maxUsers, stores: plan.maxStores }[limit];
  if (max === null) return;
  const current =
    limit === 'products' ? await prisma.product.count({ where: { merchantId } })
    : limit === 'users'  ? await prisma.user.count({ where: { merchantId, isActive: true } })
    :                      await prisma.store.count({ where: { merchantId, isActive: true } });
  if (current + adding > max) {
    throw new PlanError('LIMIT_REACHED', `Your ${plan.name} plan allows ${max} ${limit}. Upgrade to add more.`,
      { limit, max, current, currentPlan: plan.key });
  }
}

export function planErrorResponse(e: unknown) {
  if (e instanceof PlanError) return NextResponse.json({ error: e.message, code: e.code, ...e.meta }, { status: 402 });
  return null;
}