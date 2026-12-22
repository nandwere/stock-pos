// POST /api/mpesa/stk  { purpose: 'SALE' | 'REPAYMENT', amount, phone, storeId?, saleId? }
// Cashier-side: sends an STK Push to the customer's phone. The browser then polls GET /api/mpesa/stk/:id, and the
// sale / repayment is recorded with { stkPaymentId } once the prompt shows SUCCESS (see /api/sales and /api/sales/:id/repay).
import { withAudit } from '@/lib/audit.server';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, getSession } from '@/lib/auth';
import { resolveStoreId, StoreAccessError, isAdminUser } from '@/lib/store-access';
import { rateLimit } from '@/lib/rate-limit';
import { normalizeMsisdn, stkAmountFor } from '@/lib/mpesa-core';
import { startStk, StkError, stkView } from '@/lib/mpesa.server';

const err = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function __POST(request: NextRequest) {
  try {
    const session = await getSession();
    const user = await getCurrentUser();
    if (!session || !user) return err('Unauthorized', 401);
    const { merchantId } = session;
    if (!rateLimit(`stk:${user.id}`, 20, 60_000)) return err('Too many prompts. Wait a minute.', 429);

    const b = await request.json().catch(() => ({}));
    const purpose = b.purpose;
    if (purpose !== 'SALE' && purpose !== 'REPAYMENT') return err('purpose must be SALE or REPAYMENT');
    const phone = normalizeMsisdn(b.phone);
    if (!phone) return err('Enter a valid Safaricom number, e.g. 0712 345 678');
    const due = Number(b.amount);
    if (!Number.isFinite(due) || due <= 0) return err('amount must be greater than zero');

    let storeId: string | null = null;
    let accountRef = 'POS';

    if (purpose === 'SALE') {
      storeId = await resolveStoreId({ merchantId, userId: user.id, isAdmin: isAdminUser(user), requested: b.storeId });
    } else {
      if (!b.saleId) return err('saleId is required for a repayment');
      const sale = await prisma.sale.findFirst({ where: { id: String(b.saleId), merchantId }, select: { saleNumber: true, paymentMethod: true, total: true, amountPaid: true, storeId: true } });
      if (!sale) return err('Sale not found', 404);
      if (sale.paymentMethod !== 'CREDIT') return err('Only credit sales can take repayments');
      const balance = Number(sale.total) - Number(sale.amountPaid);
      if (balance <= 0) return err('This sale is already fully paid', 409);
      if (due > balance + 1e-9) return err(`Amount exceeds the outstanding balance of ${balance.toFixed(2)}`);
      storeId = sale.storeId;
      accountRef = sale.saleNumber;
    }

    const stk = await startStk({
      merchantId, purpose, amount: stkAmountFor(due), phone, accountRef,
      description: purpose === 'SALE' ? 'Payment' : 'Repayment', storeId, userId: user.id,
    });
    return NextResponse.json(stkView(stk), { status: 201 });
  } catch (e) {
    if (e instanceof StkError) return err(e.message, e.status);
    if (e instanceof StoreAccessError) return err(e.message, e.status);
    console.error('POST /api/mpesa/stk', e);
    return err('Could not start the M-Pesa payment', 500);
  }
}

// GET /api/mpesa/stk → what this business can use: { available } for POS / storefront (its own till),
// { platformAvailable } for paying its plan (the platform's shortcode).
export async function GET() {
  const session = await getSession();
  if (!session) return err('Unauthorized', 401);
  const serverReady = Boolean(process.env.MPESA_CALLBACK_SECRET && (process.env.APP_BASE_URL || process.env.APP_URL));
  const cfg = await prisma.merchantMpesa.findUnique({ where: { merchantId: session.merchantId }, select: { enabled: true } });
  const e = process.env;
  return NextResponse.json({
    available: Boolean(serverReady && cfg?.enabled && e.MPESA_SECRET_KEY),
    platformAvailable: Boolean(serverReady && e.MPESA_CONSUMER_KEY && e.MPESA_CONSUMER_SECRET && e.MPESA_SHORTCODE && e.MPESA_PASSKEY),
  });
}

export const POST = withAudit(__POST);
