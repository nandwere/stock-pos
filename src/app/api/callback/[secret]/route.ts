// POST /api/mpesa/callback/<MPESA_CALLBACK_SECRET> — Safaricom posts the STK Push result here. Public by necessity.
// Safaricom does not sign callbacks, so the URL itself is the secret, the prompt must already exist (looked up by
// CheckoutRequestID, which only we and Safaricom know), and a result whose amount differs from what we asked is rejected.
import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { parseStkCallback } from '@/lib/mpesa-core';
import { applyCallback } from '@/lib/mpesa.server';

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const ACK = { ResultCode: 0, ResultDesc: 'Accepted' };

export async function POST(request: NextRequest, { params }: { params: Promise<{ secret: string }> }) {
  const { secret } = await params;
  const expected = process.env.MPESA_CALLBACK_SECRET;
  if (!expected || !same(secret, expected)) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const cb = parseStkCallback(await request.json().catch(() => console.warn('Failed to parse callback body')));
  if (!cb) return NextResponse.json({ ResultCode: 1, ResultDesc: 'Unrecognised payload' }, { status: 400 });

  try {
    console.log('[mpesa callback] applying', cb.checkoutRequestId, cb.resultCode, cb.amount, cb.phone);
    await applyCallback(cb);
  } catch (e) {
    // 500 so Safaricom may retry; applying is idempotent.
    console.error('[mpesa callback] failed to apply', cb.checkoutRequestId, e);
    return NextResponse.json({ ResultCode: 1, ResultDesc: 'Try again' }, { status: 500 });
  }
  return NextResponse.json(ACK);
}
