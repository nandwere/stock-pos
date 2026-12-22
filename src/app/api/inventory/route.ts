// src/app/api/inventory/route.ts
import { withAudit } from '@/lib/audit.server';
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getSession, hasPermission, getCurrentUser } from '@/lib/auth';
import { recordPriceChange } from '@/lib/stock-history';
import { guardLimit } from '@/lib/plan-guard';
import { parseImageUrl } from '@/lib/image-url';
import { resolveStoreId, StoreAccessError, isAdminUser } from '@/lib/store-access';

export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { merchantId } = session;
    const url = new URL(request.url);
    const q = url.searchParams.get('q')?.trim();
    const category = url.searchParams.get('category');
    const stock = url.searchParams.get('stock'); // 'low' | 'out' | undefined
    const take = Number(url.searchParams.get('take') ?? 100);
    const skip = Number(url.searchParams.get('skip') ?? 0);

    // NEW: with ?storeId= every product's `currentStock` is THAT store's quantity (what the POS needs);
    // `totalStock` carries the merchant-wide figure. Without it, behaviour is unchanged (merchant-wide totals).
    let storeId: string | null = null;
    const requestedStore = url.searchParams.get('storeId');
    if (requestedStore) {
      const user = await getCurrentUser();
      if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      storeId = await resolveStoreId({ merchantId, userId: user.id, isAdmin: isAdminUser(user), requested: requestedStore });
    }

    const where: any = {
      merchantId, isActive: true
    };
    if (q) {
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { sku: { contains: q, mode: 'insensitive' } },
        { barcode: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (category) where.category = category;

    const reorder = Number(url.searchParams.get('reorder') ?? 0);
    if (storeId) {
      if (stock === 'low') where.storeStocks = { some: { storeId, quantity: { lte: reorder } } };
      if (stock === 'out') where.storeStocks = { some: { storeId, quantity: { equals: 0 } } };
    } else {
      if (stock === 'low') where.currentStock = { lte: reorder };
      if (stock === 'out') where.currentStock = { equals: 0 };
    }

    const [data, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy: { name: 'asc' },
        take,
        skip,
        include: {
          category: true,
          ...(storeId ? { storeStocks: { where: { storeId }, select: { quantity: true } } } : {}),
        },
      }),
      prisma.product.count({ where }),
    ]);

    const rows = storeId
      ? (data as any[]).map(({ storeStocks, ...p }) => ({
          ...p,
          totalStock: p.currentStock,
          currentStock: storeStocks?.[0]?.quantity ?? 0,
        }))
      : data;

    return NextResponse.json({ data: rows || [], meta: { total } });
  } catch (error) {
    if (error instanceof StoreAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Inventory GET error:', error);
    return NextResponse.json({ error: 'Failed to fetch inventory' }, { status: 500 });
  }
}

async function __POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { merchantId } = session;

    // Catches exactly the case that produced this error — a session that
    // exists but doesn't carry merchantId — before it reaches Prisma as a
    // confusing "Argument `merchant` is missing" instead of this clear one.
    if (!merchantId) {
      console.error('Session missing merchantId:', session);
      return NextResponse.json({ error: 'Session is missing merchant context' }, { status: 401 });
    }

    // require create permission (owner)
    if (!(await hasPermission('products.create'))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const { description, name, sku, categoryId, costPrice, sellingPrice, currentStock, reorderLevel, unit, isActive, showOnStorefront, isService, packSize, packLabel, packPrice } = body;
    let imageUrl: string | undefined;
    if (body.imageUrl) {
      const parsed = parseImageUrl(body.imageUrl);
      if ('error' in parsed) return NextResponse.json({ error: `Image: ${parsed.error}` }, { status: 400 });
      imageUrl = parsed.url;
    }

    const isServiceItem = Boolean(isService);

    if (!categoryId || !name || costPrice == null || sellingPrice == null || !unit || (!isServiceItem && currentStock == null)) {
      return NextResponse.json({ error: 'Missing fields' }, { status: 400 });
    }

    // Verify the category belongs to this merchant before using it
    const categoryRecord = await prisma.category.findFirst({
      where: { id: categoryId, merchantId },
    });

    const merchantRecord = await prisma.merchant.findUnique({
      where: { id: merchantId },
    });

    if (!merchantRecord) {
      return NextResponse.json({ error: 'Merchant not found' }, { status: 404 });
    }

    if (!categoryRecord) {
      return NextResponse.json({ error: 'Category not found' }, { status: 404 });
    }

    const limitBlock = await guardLimit({ merchantId }, 'maxProducts', await prisma.product.count({ where: { merchantId } }));
    if (limitBlock) return limitBlock;

    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // NEW: opening stock lands in one store (body.storeId, else the main store); every other store starts at 0.
    const initialStoreId = await resolveStoreId({ merchantId, userId: user.id, isAdmin: isAdminUser(user), requested: body.storeId });
    const initialQty = new Prisma.Decimal(isServiceItem ? 0 : currentStock ?? 0);

    const product = await prisma.$transaction(async (tx: any) => {
      const created = await tx.product.create({
        data: {
          name, description, sku, costPrice, sellingPrice,
          currentStock: isServiceItem ? 0 : currentStock,   // merchant-wide total (== sum of store rows)
          reorderLevel: isServiceItem ? 0 : reorderLevel,
          unit, isActive, showOnStorefront, isService: isServiceItem,
          packSize: !isServiceItem && Number(packSize) > 0 ? packSize : null,
          packLabel: !isServiceItem && Number(packSize) > 0 && packLabel ? String(packLabel).trim() : null,
          packPrice: !isServiceItem && Number(packSize) > 0 && Number(packPrice) > 0 ? packPrice : null,
          ...(imageUrl ? { imageUrl } : {}),
          merchant: { connect: { id: merchantId } },
          category: { connect: { id: categoryId } },
        },
        select: {
          id: true, sku: true, name: true, costPrice: true, sellingPrice: true,
          currentStock: true, unit: true, isActive: true, showOnStorefront: true,
          isService: true, createdAt: true,
        },
      });

      if (!isServiceItem) {
        const stores = await tx.store.findMany({ where: { merchantId, isActive: true }, select: { id: true } });
        await tx.storeStock.createMany({
          data: stores.map((s: { id: string }) => ({
            storeId: s.id, productId: created.id, quantity: s.id === initialStoreId ? initialQty : 0,
          })),
        });
      }

      // Opening balance (the product was created with this stock, so we write
      // the ledger row directly instead of going through applyStockChange)
      if (!isServiceItem && initialQty.gt(0)) {
        await tx.stockMovement.create({
          data: {
            merchantId,
            storeId: initialStoreId,
            productId: created.id,
            userId: user.id,
            type: 'OPENING',
            quantityChange: initialQty,
            stockBefore: 0,
            stockAfter: initialQty,
            note: 'Initial stock on product creation',
          },
        });
      }

      await recordPriceChange(tx, {
        merchantId,
        productId: created.id,
        userId: user.id,
        before: null,
        after: { costPrice, sellingPrice },
        reason: 'Initial price',
      });

      return created;
    });
    return NextResponse.json(product, { status: 201 });
  } catch (error: any) {
    if (error instanceof StoreAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    // SKU collision is unique per merchant — surface it clearly
    if (error.code === 'P2002') {
      return NextResponse.json({ error: 'A product with this SKU already exists' }, { status: 409 });
    }
    console.error('POST /api/inventory', error);
    return NextResponse.json({ error: 'Failed to create product' }, { status: 500 });
  }
}

export const POST = withAudit(__POST);
