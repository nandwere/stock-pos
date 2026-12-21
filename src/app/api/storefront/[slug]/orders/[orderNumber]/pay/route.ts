// Pay a storefront order up front with M-Pesa STK Push. Public (guest checkout), so every call must prove it knows the
// phone number the order was placed with, the same rule the order-tracking page uses.
//   POST { orderPhone, payPhone? } → sends the prompt (payPhone defaults to the order phone)
//   GET  ?phone=<orderPhone>       → { paid, receipt, stk }  (the page polls this; it also asks Safaricom when the callback is late)
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { normalizeMsisdn, stkAmountFor } from '@/lib/mpesa-core';
import { refreshPending, startStk, StkError, stkView } from '@/lib/mpesa.server';

const err = (error: string, status = 400) => NextResponse.json({ error }, { status });
type Ctx = { params: Promise<{ slug: string; orderNumber: string }> };

async function findOrder(slug: string, orderNumber: string, phone: string | null | undefined) {
  const merchant = await prisma.merchant.findUnique({ where: { slug }, select: { id: true, isActive: true, storefrontEnabled: true } });
  if (!merchant || !merchant.isActive || !merchant.storefrontEnabled) return null;
  const order = await prisma.order.findFirst({ where: { orderNumber, merchantId: merchant.id } });
  // same answer for "no such order" and "wrong phone": do not reveal which orders exist
  if (!order || !phone || order.customerPhone.trim() !== phone.trim()) return null;
  return order;
}

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { slug, orderNumber } = await params;
    if (!rateLimit(`order-pay-ip:${clientIp(request)}`, 15, 600_000) || !rateLimit(`order-pay:${orderNumber}`, 6, 600_000)) {
      return err('Too many attempts. Please wait a few minutes.', 429);
    }
    const b = await request.json().catch(() => ({}));
    const order = await findOrder(slug, orderNumber, b.orderPhone);
    if (!order) return err('Order not found. Check the order number and phone number.', 404);
    if (order.paidAt) return err('This order is already paid.', 409);
    if (order.status === 'CANCELLED' || order.status === 'DELIVERED') return err(`This order is ${order.status.toLowerCase()}.`, 409);

    const phone = normalizeMsisdn(b.payPhone || order.customerPhone);
    if (!phone) return err('Enter a valid Safaricom number, e.g. 0712 345 678');

    const live = await prisma.stkPayment.findFirst({
      where: { orderId: order.id, status: 'PENDING', createdAt: { gt: new Date(Date.now() - 90_000) } },
    });
    if (live) return NextResponse.json(stkView(live));

    const stk = await startStk({
      merchantId: order.merchantId, purpose: 'ORDER', amount: stkAmountFor(Number(order.total)), phone,
      accountRef: order.orderNumber.replace(/[^A-Za-z0-9]/g, ''), description: 'Order', orderId: order.id,
    });
    return NextResponse.json(stkView(stk), { status: 201 });
  } catch (e) {
    if (e instanceof StkError) return err(e.message, e.status);
    console.error('POST storefront order pay', e);
    return err('Could not start the M-Pesa payment', 500);
  }
}

export async function GET(request: NextRequest, { params }: Ctx) {
  const { slug, orderNumber } = await params;
  if (!rateLimit(`order-pay-poll:${clientIp(request)}:${orderNumber}`, 300, 600_000)) return err('Too many requests.', 429);
  const order = await findOrder(slug, orderNumber, new URL(request.url).searchParams.get('phone'));
  if (!order) return err('Order not found.', 404);

  let latest = await prisma.stkPayment.findFirst({ where: { orderId: order.id }, orderBy: { createdAt: 'desc' } });
  if (latest?.status === 'PENDING') latest = (await refreshPending(latest.id, order.merchantId)) ?? latest;
  const fresh = latest?.status === 'SUCCESS' ? await prisma.order.findUnique({ where: { id: order.id }, select: { paidAt: true, paymentRef: true } }) : null;
  const paidAt = order.paidAt ?? fresh?.paidAt ?? null;
  return NextResponse.json({
    paid: Boolean(paidAt),
    receipt: order.paymentRef ?? fresh?.paymentRef ?? null,
    stk: latest ? stkView(latest) : null,
  });
}
