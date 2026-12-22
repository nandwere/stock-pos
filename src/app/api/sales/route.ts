import { withAudit } from '@/lib/audit.server';
import { packSaving } from '@/lib/pack-pricing';
import { NextRequest, NextResponse } from 'next/server';
import { addDays, isYmd, zonedDayStart } from '@/lib/reports/dates';
import { prisma } from '@/lib/prisma';
import { generateSaleNumber } from '@/lib/stock-calculations';
import { getCurrentUser, getSession } from '@/lib/auth';
import { PaymentMethod } from '@prisma/client';
import { applyStockChange, InsufficientStockError } from '@/lib/stock-history';
import { resolveStoreId, StoreAccessError, isAdminUser } from '@/lib/store-access';
import {
  earnPoints, redeemPoints, findOrCreateCustomer, getActiveProgram, quoteRedemption, normalizePhone, LoyaltyError,
} from '@/lib/loyalty';
import { planErrorResponse,requireFeature } from '@/lib/plan-gate';
import { claimProblem } from '@/lib/mpesa-core';

// A confirmed M-Pesa STK Push can be spent on exactly one sale; anything wrong with it is the cashier's to fix, not a 500.
class SaleStkError extends Error { constructor(public status: number, message: string) { super(message); } }

const round3 = (n: number) => Math.round(n * 1000) / 1000;

// Loose E.164-ish check — same rule the frontend uses, enforced again here
// because client-side validation is a UX nicety, not a guarantee.
const isValidPhone = (phone: string) => /^\+?\d{7,15}$/.test(phone.trim());

async function __POST(request: NextRequest) {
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

    const body = await request.json();
    const { items, paymentMethod, customerName, customerPhone, dueDate, amountPaid, notes, draftId, depositMethod, storeId, stkPaymentId } = body;
    const redeemRequested = Number(body.redeemPoints ?? 0);

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'At least one item is required' }, { status: 400 });
    }
    if (!Object.values(PaymentMethod).includes(paymentMethod)) {
      return NextResponse.json({ error: `Invalid payment method: ${paymentMethod}` }, { status: 400 });
    }
    if (paymentMethod === PaymentMethod.CREDIT) {
      try { await requireFeature(merchantId, 'customer_credit'); }
      catch (e) { const r = planErrorResponse(e); if (r) return r; throw e; }
    }
    if (depositMethod != null && !['CASH', 'CARD', 'MOBILE_MONEY'].includes(depositMethod)) {
      return NextResponse.json({ error: 'Invalid depositMethod' }, { status: 400 });
    }
    if (stkPaymentId != null) {
      const viaMpesa = paymentMethod === PaymentMethod.MOBILE_MONEY
        || (paymentMethod === PaymentMethod.CREDIT && depositMethod === 'MOBILE_MONEY');
      if (typeof stkPaymentId !== 'string' || !viaMpesa) {
        return NextResponse.json({ error: 'stkPaymentId only goes with an M-Pesa payment' }, { status: 400 });
      }
    }
    if (!Number.isInteger(redeemRequested) || redeemRequested < 0) {
      return NextResponse.json({ error: 'redeemPoints must be a whole number' }, { status: 400 });
    }
    // Optional for non-credit sales (used for loyalty), still validated when present.
    if (customerPhone && !isValidPhone(customerPhone)) {
      return NextResponse.json({ error: 'customerPhone is not a valid phone number' }, { status: 400 });
    }
    for (const item of items) {
      if (!item.productId || typeof item.quantity !== 'number' || item.quantity <= 0) {
        return NextResponse.json({ error: 'Each item needs a productId and a positive quantity' }, { status: 400 });
      }
      if (typeof item.unitPrice !== 'number' || item.unitPrice < 0) {
        return NextResponse.json({ error: 'Each item needs a valid unitPrice' }, { status: 400 });
      }
      if (item.discount != null && (typeof item.discount !== 'number' || item.discount < 0)) {
        return NextResponse.json({ error: 'discount must be a non-negative number' }, { status: 400 });
      }
    }

    // ── Credit-specific validation ──────────────────────────────────────
    // Mirrors the PaymentModal's requiredness rules, re-checked server-side.
    let parsedDueDate: Date | undefined;
    if (paymentMethod === PaymentMethod.CREDIT) {
      if (!customerName || typeof customerName !== 'string' || !customerName.trim()) {
        return NextResponse.json({ error: 'customerName is required for credit sales' }, { status: 400 });
      }
      if (!customerPhone || !isValidPhone(customerPhone)) {
        return NextResponse.json({ error: 'A valid customerPhone is required for credit sales' }, { status: 400 });
      }
      if (!dueDate) {
        return NextResponse.json({ error: 'dueDate is required for credit sales' }, { status: 400 });
      }
      parsedDueDate = new Date(dueDate);
      if (isNaN(parsedDueDate.getTime())) {
        return NextResponse.json({ error: 'dueDate is not a valid date' }, { status: 400 });
      }
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (parsedDueDate < today) {
        return NextResponse.json({ error: 'dueDate cannot be in the past' }, { status: 400 });
      }
      if (amountPaid != null && (typeof amountPaid !== 'number' || amountPaid < 0)) {
        return NextResponse.json({ error: 'amountPaid must be a non-negative number' }, { status: 400 });
      }
    }

    // ── Which store is this sale for? ───────────────────────────────────
    const resolvedStoreId = await resolveStoreId({ merchantId, userId: user.id, isAdmin: isAdminUser(user), requested: storeId });

    const products = await prisma.product.findMany({
      where: { id: { in: items.map((i: any) => i.productId) }, merchantId },
      select: { id: true, name: true, costPrice: true, isService: true, sellingPrice: true, packSize: true, packPrice: true },
    });
    const productById = new Map(products.map(p => [p.id, p]));

    for (const item of items) {
      if (!productById.has(item.productId)) {
        return NextResponse.json({ error: `Product ${item.productId} not found` }, { status: 404 });
      }
    }

    const lineItems = items.map((item: any) => {
      const product = productById.get(item.productId)!;
      const gross = round3(item.quantity * item.unitPrice);
      // Bag price: computed here from the product, never trusted from the client. Shows up as line discount.
      const bagSaving = packSaving(item.quantity, item.unitPrice, {
        sellingPrice: Number(product.sellingPrice), packSize: product.packSize?.toString(), packPrice: product.packPrice?.toString(),
      });
      const discount = round3((item.discount ?? 0) + bagSaving);
      const net = round3(gross - discount);

      return {
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        costPrice: Number(product.costPrice),
        discount,
        subtotal: net,
        _gross: gross,
      };
    });

    const saleSubtotal = round3(lineItems.reduce((sum: number, li: any) => sum + li._gross, 0));
    const preLoyaltyTotal = round3(saleSubtotal - lineItems.reduce((sum: number, li: any) => sum + li.discount, 0));

    // ── Loyalty redemption (quoted here, applied atomically inside the transaction) ──
    const phoneNorm = customerPhone ? normalizePhone(customerPhone) : null;
    let loyaltyDiscount = 0;
    if (redeemRequested > 0) {
      const program = await getActiveProgram(prisma, merchantId);
      if (!program) return NextResponse.json({ error: 'Loyalty points are not available.' }, { status: 400 });
      if (!phoneNorm) return NextResponse.json({ error: 'Enter the customer phone number to redeem points.' }, { status: 400 });
      const existing = await prisma.customer.findUnique({
        where: { merchantId_phone: { merchantId, phone: phoneNorm } }, select: { loyaltyPoints: true },
      });
      if (!existing) return NextResponse.json({ error: 'This customer has no points yet.' }, { status: 400 });
      loyaltyDiscount = round3(quoteRedemption(program, existing.loyaltyPoints, redeemRequested, preLoyaltyTotal));
    }

    // Spread the loyalty discount across the lines in proportion to their value, so SaleItem rows still sum
    // to the sale total and every existing report (revenue, profit, per-product) stays correct.
    if (loyaltyDiscount > 0) {
      const netSum = lineItems.reduce((a: number, li: any) => a + li.subtotal, 0);
      let allocated = 0;
      lineItems.forEach((li: any, i: number) => {
        const share = i === lineItems.length - 1
          ? round3(loyaltyDiscount - allocated)
          : round3((loyaltyDiscount * li.subtotal) / netSum);
        allocated = round3(allocated + share);
        li.discount = round3(li.discount + share);
        li.subtotal = round3(li.subtotal - share);
      });
    }

    const saleDiscount = round3(lineItems.reduce((sum: number, li: any) => sum + li.discount, 0));
    const saleTotal = round3(saleSubtotal - saleDiscount);

    // Cash/mobile money: must cover the total (enforced by the modal already,
    // re-derived here rather than trusted). Credit: whatever deposit was
    // paid up front, defaulting to 0.
    const resolvedAmountPaid =
      paymentMethod === PaymentMethod.CREDIT
        ? round3(amountPaid ?? 0)
        : saleTotal;

    // Cash tendered / change (the Sale.change column already exists)
    const cashTendered =
      paymentMethod === PaymentMethod.CASH && typeof amountPaid === 'number' ? round3(amountPaid) : saleTotal;

    if (paymentMethod === PaymentMethod.CASH && cashTendered < saleTotal) {
      return NextResponse.json({ error: 'Cash tendered must cover the total' }, { status: 400 });
    }
    const change = paymentMethod === PaymentMethod.CASH ? round3(cashTendered - saleTotal) : 0;

    if (paymentMethod !== PaymentMethod.CREDIT && resolvedAmountPaid < saleTotal) {
      return NextResponse.json({ error: 'amountPaid must cover the total for non-credit sales' }, { status: 400 });
    }
    if (paymentMethod === PaymentMethod.CREDIT && resolvedAmountPaid > saleTotal) {
      return NextResponse.json({ error: 'amountPaid cannot exceed the total' }, { status: 400 });
    }

    const isCredit = paymentMethod === PaymentMethod.CREDIT;

    const { sale, loyalty } = await prisma.$transaction(async (tx) => {
      const program = await getActiveProgram(tx, merchantId);

      // A Customer record exists for credit sales (so debts attach to a person) and when loyalty is on.
      const customer =
        phoneNorm && (isCredit || program)
          ? await findOrCreateCustomer(tx, merchantId, customerName?.trim() || phoneNorm, customerPhone)
          : null;
      if (redeemRequested > 0 && !customer) throw new LoyaltyError('Customer not found for redemption.');

      const newSale = await tx.sale.create({
        data: {
          saleNumber: generateSaleNumber(),
          merchantId,
          storeId: resolvedStoreId,
          customerId: customer?.id,
          userId: user.id,
          customerName,
          customerPhone: customerPhone ? customerPhone.trim() : undefined,
          dueDate: parsedDueDate,
          notes,
          paymentMethod,
          subtotal: saleSubtotal,
          discount: saleDiscount,
          total: saleTotal,
          amountPaid: resolvedAmountPaid,
          items: {
            create: lineItems.map(({ _gross, ...li }: any) => li),
          },
          change,
          settledAt:
            isCredit && resolvedAmountPaid >= saleTotal ? new Date() : null,
        },
        include: { items: true },
      });

      for (const item of items) {
        const product = productById.get(item.productId)!;
        if (product.isService) continue;
        await applyStockChange(tx, {
          merchantId,
          storeId: resolvedStoreId,
          productId: item.productId,
          userId: user.id,
          type: 'SALE',
          change: -item.quantity,
          referenceType: 'SALE',
          referenceId: newSale.id,
        });
      }

      if (draftId) {
        await tx.draftSale.deleteMany({ where: { id: draftId, merchantId } });
      }

      if (resolvedAmountPaid > 0) {
        // Paid with an STK Push: spend the confirmed prompt on this sale (once) and carry its M-Pesa receipt as the reference.
        let reference: string | null = null;
        let payNotes: string | null = null;
        if (stkPaymentId) {
          const stk = await tx.stkPayment.findFirst({ where: { id: stkPaymentId, merchantId } });
          if (!stk) throw new SaleStkError(404, 'That M-Pesa payment was not found.');
          const problem = claimProblem(stk, { purposes: ['SALE'], payAmount: resolvedAmountPaid, storeId: resolvedStoreId });
          if (problem) throw new SaleStkError(409, problem);
          const claimed = await tx.stkPayment.updateMany({
            where: { id: stk.id, merchantId, claimedAt: null },
            data: { claimedAt: new Date(), saleId: newSale.id },
          });
          if (claimed.count === 0) throw new SaleStkError(409, 'That M-Pesa payment has already been used.');
          reference = stk.mpesaReceipt;
          payNotes = `STK Push${stk.amount !== resolvedAmountPaid ? ` (KES ${stk.amount} prompted, rounded up to whole shillings)` : ''}`;
        }
        await tx.salePayment.create({
          data: {
            merchantId,
            saleId: newSale.id,
            userId: user.id,
            kind: isCredit ? 'DEPOSIT' : 'SALE',
            method: isCredit ? (depositMethod ?? PaymentMethod.CASH) : paymentMethod,
            amount: resolvedAmountPaid,
            balanceAfter: round3(saleTotal - resolvedAmountPaid),
            reference,
            notes: payNotes,
          },
        });
      } else if (stkPaymentId) {
        throw new SaleStkError(400, 'There is nothing to pay with that M-Pesa payment.');
      }

      // ── Loyalty: redeem first, then earn on what the customer actually paid ──
      let loyalty: { earned: number; redeemed: number; balance: number } | null = null;
      if (customer && program) {
        const base = { merchantId, customerId: customer.id, saleId: newSale.id, userId: user.id };
        let redeemed = 0, earned = 0;
        if (redeemRequested > 0) {
          await redeemPoints(tx, { ...base, points: redeemRequested });   // throws if the balance changed meanwhile
          redeemed = redeemRequested;
        }
        // Credit sales with an unpaid balance earn later, when the repay route settles them.
        if (resolvedAmountPaid >= saleTotal) {
          const t = await earnPoints(tx, { ...base, amount: saleTotal });
          earned = t?.points ?? 0;
        }
        const fresh = await tx.customer.findUniqueOrThrow({ where: { id: customer.id }, select: { loyaltyPoints: true } });
        loyalty = { earned, redeemed, balance: fresh.loyaltyPoints };
      }

      return { sale: newSale, loyalty };
    }, {
      maxWait: 10000,
      timeout: 30000,
    });

    return NextResponse.json({ ...sale, loyalty }, { status: 201 });

  } catch (error: any) {
    if (error instanceof InsufficientStockError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof LoyaltyError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof StoreAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof SaleStkError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error?.code === 'P2002' && String(error?.meta?.target ?? '').includes('reference')) {
      return NextResponse.json({ error: 'That M-Pesa receipt has already been recorded.' }, { status: 409 });
    }

    console.error('Sale creation error details:', {
      message: error.message,
      code: error.code,
      meta: error.meta,
    });
    return NextResponse.json(
      { error: 'Failed to create sale', details: error.message },
      { status: 500 }
    );
  }
}


export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { merchantId } = session;
    const url = new URL(request.url);
    const q = url.searchParams.get('q')?.trim();
    const page = Number(url.searchParams.get('page') ?? 0);
    const pageSize = Number(url.searchParams.get('pageSize') ?? 20);
    const take = pageSize;
    const skip = page * pageSize;
    const paymentMethod = url.searchParams.get('paymentMethod');
    const startDate = url.searchParams.get('startDate');
    const endDate = url.searchParams.get('endDate');
    const productId = url.searchParams.get('productId');
    const storeId = url.searchParams.get('storeId');   // NEW: optional per-store filter

    const where: any = { merchantId };
    if (storeId) where.storeId = storeId;
    if (q) {
      where.OR = [
        { saleNumber: { contains: q, mode: 'insensitive' } },
        { customerName: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (paymentMethod) where.paymentMethod = paymentMethod;
    if (productId) {
      where.items = { some: { productId } };
    }
    if (startDate || endDate) {
      if ((startDate && !isYmd(startDate)) || (endDate && !isYmd(endDate))) {
        return NextResponse.json({ error: 'startDate and endDate must be YYYY-MM-DD' }, { status: 400 });
      }
      // Days are the merchant's local days (not UTC): at 01:00 in Nairobi it is still the
      // previous day in UTC, so UTC boundaries dropped the first hours of every day.
      const merchant = await prisma.merchant.findUnique({ where: { id: merchantId }, select: { timezone: true } });
      const tz = merchant?.timezone || 'Africa/Nairobi';
      where.createdAt = {};
      if (startDate) where.createdAt.gte = zonedDayStart(startDate, tz);
      if (endDate) where.createdAt.lt = zonedDayStart(addDays(endDate, 1), tz); // end of the day, exclusive
    }

    // Declared separately as `any` BEFORE Promise.all — this is what avoids the
    // strict SaleWhereInput inference that was causing the type error when it
    // was written inline inside the array.
    const productSaleWhere: any = {
      merchantId,
      ...(storeId ? { storeId } : {}),
      ...(startDate || endDate ? { createdAt: where.createdAt } : {}),
      ...(paymentMethod ? { paymentMethod } : {}),
      ...(q ? { OR: where.OR } : {}),
    };

    const [sales, total, revenueAgg, itemsAgg, productItemAgg] = await Promise.all([
      prisma.sale.findMany({
        where,
        include: { items: true, user: true },
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      prisma.sale.count({ where }),
      prisma.sale.aggregate({
        where,
        _sum: { total: true },
      }),
      prisma.saleItem.aggregate({
        where: { sale: { ...where } },
        _sum: { quantity: true },
      }),
      productId
        ? prisma.saleItem.aggregate({
          where: {
            productId,
            sale: productSaleWhere,
          },
          _sum: { quantity: true, subtotal: true },
        })
        : Promise.resolve(null),
    ]);

    return NextResponse.json({
      data: sales,
      meta: {
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
        totalRevenue: productId
          ? (productItemAgg?._sum.subtotal ?? 0)
          : (revenueAgg._sum.total ?? 0),
        totalItemsSold: productId
          ? (Number(productItemAgg?._sum.quantity) || 0)
          : (Number(itemsAgg._sum.quantity) || 0),
      },
    });
  } catch (error) {
    console.error('Get sales error:', error);
    return NextResponse.json({ error: 'Failed to fetch sales' }, { status: 500 });
  }
}

export const POST = withAudit(__POST);
