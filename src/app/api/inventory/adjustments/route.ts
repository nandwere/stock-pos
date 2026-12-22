// app/api/inventory/adjustments/route.ts
import { withAudit } from '@/lib/audit.server';
import { NextRequest, NextResponse } from 'next/server';
import { guardFeature } from '@/lib/plan-guard';
import { getCurrentUser, getSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { applyStockChange, InsufficientStockError } from '@/lib/stock-history';
import { resolveStoreId, StoreAccessError, isAdminUser } from '@/lib/store-access';
import { z } from 'zod';

const createAdjustmentSchema = z.object({
    productId: z.string().min(1, 'Product ID is required'),
    storeId: z.string().optional(),   // NEW: omitted = main store
    type: z.enum([
        'ADJUSTMENT_ADD',
        'ADJUSTMENT_REMOVE',
        'DAMAGE',
        'THEFT',
        'EXPIRY',
        'CORRECTION',]),
    quantity: z.number().positive('Quantity must be positive'),
    reason: z.string().min(1, 'Reason is required'),
    notes: z.string().optional(),
});

class ProductNotFoundError extends Error {}

async function __POST(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        const { merchantId } = session;
        { const blocked = await guardFeature(session, 'stock_adjustments'); if (blocked) return blocked; }

        const user = await getCurrentUser();
        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        // Parse and validate request body
        let body: any;
        try {
            body = await request.json();
        } catch (error) {
            return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
        }

        const validationResult = createAdjustmentSchema.safeParse(body);
        if (!validationResult.success) {
            const errors = validationResult.error.issues.map(err => ({
                field: err.path.join('.'),
                message: err.message
            }));
            return NextResponse.json({ error: 'Validation failed', details: errors }, { status: 400 });
        }

        const { productId, type, quantity, reason, notes } = validationResult.data;
        const userId = user.id;
        const storeId = await resolveStoreId({ merchantId, userId, isAdmin: isAdminUser(user), requested: validationResult.data.storeId });

        const isRemoval = ['ADJUSTMENT_REMOVE', 'DAMAGE', 'THEFT', 'EXPIRY'].includes(type);

        const result = await prisma.$transaction(async (tx) => {
            const product = await tx.product.findFirst({
                where: { id: productId, merchantId },
                select: { id: true },
            });
            if (!product) throw new ProductNotFoundError();

            const adjustment = await tx.stockAdjustment.create({
                data: { merchantId, storeId, productId, userId, type, quantity, reason, notes },
                include: {
                    product: { select: { id: true, name: true, sku: true } },
                    user: { select: { id: true, name: true, email: true } },
                    store: { select: { id: true, name: true } },
                }
            });

            // Goes through the one stock mutator: updates the store's quantity AND the merchant total,
            // guards against going below zero, and writes the ledger row (this route used to skip that).
            await applyStockChange(tx, {
                merchantId, storeId, productId, userId,
                type,                                   // same names exist in StockMovementType
                change: isRemoval ? -quantity : quantity,
                referenceType: 'ADJUSTMENT',
                referenceId: adjustment.id,
                note: reason,
            });

            return adjustment;
        }, {
            maxWait: 10000,
            timeout: 30000
        });

        return NextResponse.json({
            success: true,
            message: 'Stock adjustment created successfully',
            adjustment: result,
        }, { status: 201 });

    } catch (error) {
        if (error instanceof StoreAccessError) {
            return NextResponse.json({ error: error.message }, { status: error.status });
        }
        if (error instanceof InsufficientStockError) {
            return NextResponse.json(
                { error: `Cannot remove ${error.requested} units. Current stock in this store: ${error.available}` },
                { status: 400 }
            );
        }
        if (error instanceof ProductNotFoundError) {
            return NextResponse.json({ error: 'Product not found' }, { status: 404 });
        }
        console.error('Error creating stock adjustment:', error);
        return NextResponse.json({ error: 'Failed to create stock adjustment' }, { status: 500 });
    }
}

// GET endpoint for listing adjustments
export async function GET(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        const { merchantId } = session;
        { const blocked = await guardFeature(session, 'stock_adjustments'); if (blocked) return blocked; }

        const { searchParams } = new URL(request.url);
        const productId = searchParams.get('productId');
        const storeId = searchParams.get('storeId');
        const type = searchParams.get('type');
        const startDate = searchParams.get('startDate');
        const endDate = searchParams.get('endDate');
        const page = parseInt(searchParams.get('page') || '1');
        const limit = parseInt(searchParams.get('limit') || '50');
        const skip = (page - 1) * limit;

        const where: any = { merchantId };
        if (productId) where.productId = productId;
        if (storeId) where.storeId = storeId;
        if (type) where.type = type;

        if (startDate || endDate) {
            where.createdAt = {};
            if (startDate) where.createdAt.gte = new Date(startDate);
            if (endDate) where.createdAt.lte = new Date(endDate);
        }

        const [adjustments, total] = await Promise.all([
            prisma.stockAdjustment.findMany({
                where,
                include: {
                    product: { select: { id: true, name: true, sku: true, unit: true } },
                    user: { select: { id: true, name: true, email: true } },
                    store: { select: { id: true, name: true } },
                },
                orderBy: { createdAt: 'desc' },
                skip,
                take: limit,
            }),
            prisma.stockAdjustment.count({ where }),
        ]);

        return NextResponse.json({
            success: true,
            data: adjustments,
            meta: { total, page, limit, totalPages: Math.ceil(total / limit) }
        });

    } catch (error) {
        console.error('Error fetching adjustments:', error);
        return NextResponse.json({ error: 'Failed to fetch adjustments' }, { status: 500 });
    }
}

export const POST = withAudit(__POST);
