// POST /api/billing/invoices/:id/stk  { phone } — pay a plan invoice with an STK Push to the platform's shortcode.
// On success the callback settles the invoice (marks it PAID, receipt number, plan + expiry), so no manual review is needed.
import { withAudit } from '@/lib/audit.server';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActor } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { normalizeMsisdn } from '@/lib/mpesa-core';
import { startStk, StkError, stkView } from '@/lib/mpesa.server';

const err = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function __POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getActor();
    if (!actor) return err('Unauthorized', 401);
    if (!actor.can('billing.manage')) return err('Forbidden', 403);
    if (!rateLimit(`stk-inv:${actor.userId}`, 10, 60_000)) return err('Too many prompts. Wait a minute.', 429);

    const { id } = await params;
    const b = await request.json().catch(() => ({}));
    const phone = normalizeMsisdn(b.phone);
    if (!phone) return err('Enter a valid Safaricom number, e.g. 0712 345 678');

    const invoice = await prisma.invoice.findFirst({ where: { id, merchantId: actor.merchantId } });
    if (!invoice) return err('Invoice not found', 404);
    if (invoice.status === 'PAID') return err('This invoice is already paid', 409);
    if (invoice.status === 'VOID') return err('This invoice was voided', 409);

    // One live prompt per invoice: a double click must not send the customer two PIN requests.
    const live = await prisma.stkPayment.findFirst({
      where: { invoiceId: invoice.id, status: 'PENDING', createdAt: { gt: new Date(Date.now() - 90_000) } },
    });
    if (live) return NextResponse.json(stkView(live));

    const stk = await startStk({
      merchantId: actor.merchantId, purpose: 'INVOICE', amount: invoice.amount, phone,
      accountRef: invoice.number.replace(/[^A-Za-z0-9]/g, ''), description: 'Plan payment',
      invoiceId: invoice.id, userId: actor.userId,
    });
    return NextResponse.json(stkView(stk), { status: 201 });
  } catch (e) {
    if (e instanceof StkError) return err(e.message, e.status);
    console.error('POST /api/billing/invoices/:id/stk', e);
    return err('Could not start the M-Pesa payment', 500);
  }
}

export const POST = withAudit(__POST);
