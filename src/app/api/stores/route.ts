import { withAudit } from '@/lib/audit.server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession, handleError, HttpError } from '@/lib/api-guard';
import { requireCapacity, getEffectivePlan } from '@/lib/plan-guard';

export async function GET() {
  try {
    const s = await requireSession();
    const [stores, plan] = await Promise.all([
      prisma.store.findMany({
        where: { merchantId: s.merchantId },
        orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
        include: { _count: { select: { users: true } } },
      }),
      getEffectivePlan(s.merchantId),
    ]);
    return NextResponse.json({
      stores,
      limit: plan.maxStores,                              // null = unlimited
      used: stores.filter(x => x.isActive).length,
      planName: plan.name,
    });
  } catch (e) { return handleError(e); }
}

async function __POST(req: Request) {
  try {
    const s = await requireSession('stores.manage');
    const b = await req.json();
    const name = String(b.name ?? '').trim();
    if (name.length < 2) throw new HttpError(400, 'Store name is required.');

    await requireCapacity(s.merchantId, 'stores');

    const store = await prisma.$transaction(async tx => {
      const st = await tx.store.create({
        data: { merchantId: s.merchantId, name, address: b.address?.trim() || null, phone: b.phone?.trim() || null },
      });
      // every product gets a zero-stock row so the new store shows the full catalogue
      const products = await tx.product.findMany({ where: { merchantId: s.merchantId }, select: { id: true } });
      if (products.length) await tx.storeStock.createMany({ data: products.map(p => ({ storeId: st.id, productId: p.id })) });
      await tx.userStore.create({ data: { userId: s.userId, storeId: st.id } });
      return st;
    }, { timeout: 30_000 });

    return NextResponse.json(store, { status: 201 });
  } catch (e) { return handleError(e); }
}

export const POST = withAudit(__POST);
