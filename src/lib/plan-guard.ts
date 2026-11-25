import { NextResponse } from 'next/server';
import { getMerchantAccess } from '@/lib/plans.server';
import type { Feature } from '@/lib/plans';

interface Session {
  merchantId: string;
  role?: unknown;
  isSuperAdmin?: boolean;
}

// src/lib/plan-guard.ts — server-side enforcement. Call from route handlers.
import { prisma } from '@/lib/prisma';
import { getPlan, planHasFeature, FeatureKey, LimitKey } from '@/lib/plans';


export class PlanError extends Error {
  constructor(public code: 'FEATURE_LOCKED' | 'LIMIT_REACHED', message: string,
              public meta: Record<string, unknown> = {}) { super(message); }
}

/** The plan that actually applies right now. An expired paid plan falls back to the default plan. */
export async function getEffectivePlan(merchantId: string) {
  const m = await prisma.merchant.findUnique({
    where: { id: merchantId },
    select: { planExpiresAt: true, planConfig: true },
  });
  if (!m) throw new Error('Merchant not found');

  if (m.planExpiresAt && m.planExpiresAt < new Date()) {
    const fallback = await prisma.plan.findFirst({ where: { isDefault: true } });
    if (fallback) return fallback;
  }
  return m.planConfig;
}

async function cheapestPlanWith(feature: FeatureKey) {
  const plans = await prisma.plan.findMany({
    where: { isActive: true, isPublic: true },
    orderBy: { sortOrder: 'asc' },
  });
  return plans.find(p => planHasFeature(p, feature));
}

export async function requireFeature(merchantId: string, feature: FeatureKey) {
  const plan = await getEffectivePlan(merchantId);
  if (planHasFeature(plan, feature)) return;
  const upgrade = await cheapestPlanWith(feature);
  throw new PlanError('FEATURE_LOCKED',
    `Not available on the ${plan.name} plan.` + (upgrade ? ` Upgrade to ${upgrade.name}.` : ''),
    { feature, currentPlan: plan.key, requiredPlan: upgrade?.key });
}

/** Call BEFORE creating. `adding` = how many you're about to create (bulk imports). */
export async function requireCapacity(merchantId: string, limit: LimitKey, adding = 1) {
  const plan = await getEffectivePlan(merchantId);
  const max = { products: plan.maxProducts, users: plan.maxUsers, stores: plan.maxStores }[limit];
  if (max === null) return; // unlimited

  const current =
    limit === 'products' ? await prisma.product.count({ where: { merchantId } })
    : limit === 'users'  ? await prisma.user.count({ where: { merchantId, isActive: true } })
    :                      await prisma.store.count({ where: { merchantId, isActive: true } });

  if (current + adding > max) {
    throw new PlanError('LIMIT_REACHED',
      `Your ${plan.name} plan allows ${max} ${limit}. Upgrade to add more.`,
      { limit, max, current, currentPlan: plan.key });
  }
}

/** In a route's catch block: `return planErrorResponse(e) ?? NextResponse.json({error:'Server error'},{status:500})` */
export function planErrorResponse(e: unknown) {
  if (e instanceof PlanError) {
    return NextResponse.json({ error: e.message, code: e.code, ...e.meta }, { status: 402 });
  }
  return null;
}

/* Usage
   await requireFeature(merchantId, 'customer_credit');   // /api/sales/credit, repay
   await requireFeature(merchantId, 'reports');           // /api/reports/*
   await requireFeature(merchantId, 'shifts');
   await requireCapacity(merchantId, 'products');         // product create
   await requireCapacity(merchantId, 'products', rows.length); // CSV import
   await requireCapacity(merchantId, 'users');            // invite staff
   await requireCapacity(merchantId, 'stores');           // create store
*/


/**
 * Call at the top of any API route that should be gated.
 * Returns a 402 response if the merchant is suspended, past trial, or missing the feature,
 * or null if the check passes. Reads the live plan from the database, not the session.
 */
export async function guardFeature(session: Session, feature: Feature): Promise<NextResponse | null> {
  if (session.isSuperAdmin) return null; // platform super admins are never plan-gated

  const access = await getMerchantAccess(session.merchantId);

  if (!access?.isActive) {
    return NextResponse.json(
      { error: 'Your workspace is suspended. Contact support.', code: 'SUSPENDED' },
      { status: 402 }
    );
  }

  if (access.trialEndsAt && new Date(access.trialEndsAt) < new Date()) {
    return NextResponse.json(
      { error: 'Your trial has expired. Please upgrade to continue.', code: 'TRIAL_EXPIRED' },
      { status: 402 }
    );
  }

  if (!access.plan.features.includes(feature)) {
    return NextResponse.json(
      { error: 'This feature requires a higher plan.', code: 'PLAN_LIMIT', feature, current: access.plan.key, upgrade: true },
      { status: 402 }
    );
  }

  return null;
}

/**
 * `current` is how many the merchant already has. Blocks creating one more once the plan's limit is reached.
 * A null limit means unlimited.
 */
export async function guardLimit(
  session: Session,
  resource: 'maxProducts' | 'maxUsers',
  current: number
): Promise<NextResponse | null> {
  const access = await getMerchantAccess(session.merchantId);
  if (!access) return NextResponse.json({ error: 'Merchant not found' }, { status: 404 });

  const limit = access.plan[resource];
  if (limit !== null && current >= limit) {
    return NextResponse.json(
      {
        error:   `You've reached the ${resource === 'maxProducts' ? 'product' : 'user'} limit for your plan (${limit}).`,
        code:    'USAGE_LIMIT',
        limit,
        current,
        upgrade: true,
      },
      { status: 402 }
    );
  }

  return null;
}
