// src/app/api/stock-counts/route.ts
import { withAudit } from '@/lib/audit.server';
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { guardFeature } from '@/lib/plan-guard';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, getSession } from '@/lib/auth';
import { applyStockChange, InsufficientStockError } from '@/lib/stock-history';
import { resolveStoreId, StoreAccessError, isAdminUser } from '@/lib/store-access';

async function __POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { merchantId } = session;
    { const blocked = await guardFeature(session, 'reports'); if (blocked) return blocked; }
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { counts } = body;
    if (!Array.isArray(counts) || counts.length === 0) {
      return NextResponse.json({ error: 'counts must be a non-empty array' }, { status: 400 });
    }
    for (const c of counts) {
      if (!c.productId || typeof c.actualStock !== 'number' || c.actualStock < 0 || typeof c.expectedStock !== 'number') {
        return NextResponse.json({ error: 'Each count needs productId, expectedStock and a non-negative actualStock' }, { status: 400 });
      }
    }

    const storeId = await resolveStoreId({ merchantId, userId: user.id, isAdmin: isAdminUser(user), requested: body.storeId });

    // every product must belong to this merchant
    const ids = [...new Set(counts.map((c: any) => c.productId))] as string[];
    const owned = await prisma.product.count({ where: { id: { in: ids }, merchantId } });
    if (owned !== ids.length) {
      return NextResponse.json({ error: 'One or more products were not found' }, { status: 404 });
    }

    const results = await prisma.$transaction(async (tx) => {
      const out = [];
      for (const c of counts) {
        const created = await tx.stockCount.create({
          data: {
            productId: c.productId,
            merchantId,
            storeId,
            userId: user.id,
            expectedQty: c.expectedStock,
            actualQty: c.actualStock,
            variance: c.actualStock - c.expectedStock,
            notes: c.notes,
          },
        });
        out.push(created);

        // Reconcile THIS store to the counted figure. The delta is taken from the live quantity (not the client's
        // "expected"), so the store ends at exactly actualStock even if sales happened during the count.
        const row = await tx.storeStock.findUnique({
          where: { storeId_productId: { storeId, productId: c.productId } }, select: { quantity: true },
        });
        const delta = new Prisma.Decimal(c.actualStock).minus(row?.quantity ?? 0);
        if (!delta.isZero()) {
          await applyStockChange(tx, {
            merchantId, storeId, productId: c.productId, userId: user.id,
            type: 'COUNT', change: delta, referenceType: 'STOCK_COUNT', referenceId: created.id, note: c.notes,
          });
        }
      }
      return out;
    }, { maxWait: 10000, timeout: 60000 });

    return NextResponse.json(results, { status: 201 });
  } catch (error) {
    if (error instanceof StoreAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof InsufficientStockError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error('Stock count error:', error);
    return NextResponse.json({ error: 'Failed to save stock count' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    // FIX: this handler had no auth and no merchant filter, so it returned EVERY merchant's stock counts.
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { merchantId } = session;

    const url = new URL(request.url);
    const date = url.searchParams.get('date'); // ISO date or undefined => today
    const startDate = url.searchParams.get('startDate');
    const endDate = url.searchParams.get('endDate');
    const storeId = url.searchParams.get('storeId');

    const where: any = { merchantId };
    if (storeId) where.storeId = storeId;
    if (date) {
      const d = new Date(date);
      const start = new Date(d.toISOString().slice(0, 10));
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      where.countDate = { gte: start, lt: end };
    } else if (startDate || endDate) {
      where.countDate = {};
      if (startDate) where.countDate.gte = new Date(startDate);
      if (endDate) where.countDate.lte = new Date(endDate);
    }

    const counts = await prisma.stockCount.findMany({
      where,
      include: { product: true, user: true, store: { select: { id: true, name: true } } },
      orderBy: { countDate: 'desc' },
      take: 1000
    });

    return NextResponse.json({ data: counts });
  } catch (error) {
    console.error('Stock count GET error:', error);
    return NextResponse.json({ error: 'Failed to fetch stock counts' }, { status: 500 });
  }
}

export const POST = withAudit(__POST);
