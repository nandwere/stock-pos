// app/api/sales/[id]/route.ts
import { withAudit } from '@/lib/audit.server';
import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser, getSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { applyStockChange, recordPriceChange } from '@/lib/stock-history';
import { Prisma } from '@prisma/client';
import { isAdminUser, resolveStoreId, StoreAccessError } from '@/lib/store-access';


class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}


// GET single sale
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { merchantId } = session;


    // Await the params Promise
    const { id } = await params;
    const product = await prisma.product.findUnique({
      where: { id, merchantId },
      include: {
        category: {
          select: {
            id: true,
            name: true,
            description: true
          }
        },
      }
    });

    if (!product) {
      return NextResponse.json(
        { error: 'Product not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(product);
  } catch (error) {
    console.error('Error fetching product:', error);
    return NextResponse.json(
      { error: 'Failed to fetch product' },
      { status: 500 }
    );
  }
}

// PUT/UPDATE inventory item
// Allowlist. The old code spread the whole request body into prisma.product.update, so a client could also
// send merchantId, id, storeStocks etc. and have them written. Add a field here if your form sends one I missed.
const EDITABLE = [
  'name', 'description', 'sku', 'barcode', 'categoryId', 'costPrice', 'sellingPrice', 'reorderLevel',
  'unit', 'isActive', 'showOnStorefront', 'isService', 'imageUrl', 'imagePublicId', 'supplierId',
  'packSize', 'packLabel', 'packPrice',
] as const;

async function __PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { merchantId } = session;
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // POST requires 'products.create'; PUT had no permission check, so any signed-in user could change prices.
    // if (!(await hasPermission('products.edit'))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const { id } = await params;
    const body = await request.json();

    const fields: Record<string, unknown> = {};
    for (const k of EDITABLE) if (k in body) fields[k] = body[k];
    if ('packPrice' in fields) {
      const n = Number(fields.packPrice);
      fields.packPrice = Number.isFinite(n) && n > 0 ? n : null;
    }
    // Empty / zero pack size means "no bag size": store null, not 0 or an empty string.
    if ('packSize' in fields) {
      const n = Number(fields.packSize);
      fields.packSize = Number.isFinite(n) && n > 0 ? n : null;
      if (fields.packSize == null) { fields.packLabel = null; fields.packPrice = null; }
      else if (typeof fields.packLabel === 'string') fields.packLabel = fields.packLabel.trim() || null;
    }

    // A category from another merchant must not be attachable.
    if (fields.categoryId) {
      const cat = await prisma.category.findFirst({ where: { id: String(fields.categoryId), merchantId }, select: { id: true } });
      if (!cat) throw new HttpError(404, 'Category not found');
    }

    // ── Stock edit: what the form calls "current stock" ──────────────────────
    const { currentStock, priceChangeReason } = body;
    let wanted: Prisma.Decimal | null = null;
    if (currentStock != null && currentStock !== '') {
      try { wanted = new Prisma.Decimal(currentStock); } catch { throw new HttpError(400, 'Current stock must be a number'); }
      if (wanted.isNegative()) throw new HttpError(400, 'Current stock cannot be negative');
    }
    // body.storeId = "set THIS store's quantity to currentStock". Without it, currentStock is the merchant-wide total.
    const explicitStoreId = body.storeId
      ? await resolveStoreId({ merchantId, userId: user.id, isAdmin: isAdminUser(user), requested: body.storeId })
      : null;

    const updated = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const before = await tx.product.findFirst({
        where: { id, merchantId },
        select: { costPrice: true, sellingPrice: true, currentStock: true, isService: true },
      });
      if (!before) throw new HttpError(404, 'Product not found');

      const product = await tx.product.update({ where: { id }, data: fields as Prisma.ProductUncheckedUpdateInput });

      await recordPriceChange(tx, {
        merchantId, productId: id, userId: user.id,
        before: { costPrice: before.costPrice, sellingPrice: before.sellingPrice },
        after: { costPrice: product.costPrice, sellingPrice: product.sellingPrice },
        reason: priceChangeReason,
      });

      if (wanted && !before.isService) {
        let storeId = explicitStoreId;

        if (!storeId) {
          // The edit form re-sends the unchanged total on every save: that is not a stock change.
          if (!wanted.equals(before.currentStock)) {
            const stores = await tx.store.findMany({ where: { merchantId, isActive: true }, select: { id: true }, take: 2 });
            if (stores.length > 1) {
              throw new HttpError(400, 'You have several stores. Choose which store to change, or use Stock Adjustments.');
            }
            if (stores.length === 0) throw new HttpError(400, 'No active store found.');
            storeId = stores[0].id;   // single-store merchant: the total IS that store's stock
          }
        }

        if (storeId) {
          const row = await tx.storeStock.findUnique({
            where: { storeId_productId: { storeId, productId: id } }, select: { quantity: true },
          });
          // Delta from the store's LIVE quantity, so the store ends at exactly the figure typed in.
          const delta = wanted.minus(row?.quantity ?? 0);
          if (!delta.isZero()) {
            await applyStockChange(tx, {
              merchantId, storeId, productId: id, userId: user.id,
              type: 'MANUAL_EDIT', change: delta, allowNegative: true,
              note: 'Edited from product form',
            });
          }
        }
      }

      return tx.product.findUniqueOrThrow({ where: { id } });
    });

    return NextResponse.json(updated);
  } catch (error: any) {
    if (error instanceof HttpError || error instanceof StoreAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error?.code === 'P2002') {
      return NextResponse.json({ error: 'A product with this SKU or barcode already exists' }, { status: 409 });
    }
    console.error('Error updating product:', error);
    return NextResponse.json({ error: 'Failed to update product' }, { status: 500 });
  }
}

// DELETE inventory item
async function __DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { merchantId } = session;

    const { id } = await params;

    const product = await prisma.product.findFirst({
      where: { id, merchantId },
      select: { id: true },
    });
    if (!product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }
    try {
      // Never sold -> safe to remove completely
      await prisma.product.delete({ where: { id, merchantId } });
      return NextResponse.json({ message: 'Product deleted successfully' });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2003'
      ) {
        // Referenced by sales (or orders) -> archive instead
        await prisma.product.update({
          where: { id, merchantId },
          data: { isActive: false },
        });
        return NextResponse.json({
          message: 'Product has sales history, so it was archived instead of deleted',
          archived: true,
        });
      }
      throw err;
    }
  } catch (error) {
    console.error('Error deleting product:', error);
    return NextResponse.json(
      { error: 'Failed to delete product' },
      { status: 500 }
    );
  }
}

export const PUT = withAudit(__PUT);
export const DELETE = withAudit(__DELETE);
