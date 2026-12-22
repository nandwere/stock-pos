// GET / PUT /api/merchants/mpesa — the merchant's own Daraja credentials (where customer STK payments are paid to).
// Secrets are write-only: GET reports whether they are set, never what they are. A blank secret on PUT keeps the saved one.
import { withAudit } from '@/lib/audit.server';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActor } from '@/lib/auth';
import { encryptSecret } from '@/lib/mpesa-secrets.server';

const err = (error: string, status = 400) => NextResponse.json({ error }, { status });

function serverReady() {
  return {
    callbackConfigured: Boolean(process.env.MPESA_CALLBACK_SECRET && (process.env.APP_BASE_URL || process.env.APP_URL)),
    secretKeyConfigured: Boolean(process.env.MPESA_SECRET_KEY),
    callbackUrl: process.env.MPESA_CALLBACK_SECRET
      ? `${(process.env.APP_BASE_URL || process.env.APP_URL || '').replace(/\/$/, '')}/api/mpesa/callback/…`
      : null,
  };
}

export async function GET() {
  const actor = await getActor();
  if (!actor) return err('Unauthorized', 401);
  if (!actor.can('settings.edit')) return err('Forbidden', 403);
  const row = await prisma.merchantMpesa.findUnique({ where: { merchantId: actor.merchantId } });
  return NextResponse.json({
    configured: Boolean(row),
    enabled: row?.enabled ?? false,
    environment: row?.environment ?? 'sandbox',
    shortcode: row?.shortcode ?? '',
    transactionType: row?.transactionType ?? 'CustomerPayBillOnline',
    partyB: row?.partyB ?? '',
    hasConsumerKey: Boolean(row?.consumerKey), hasConsumerSecret: Boolean(row?.consumerSecret), hasPasskey: Boolean(row?.passkey),
    server: serverReady(),
  });
}

async function __PUT(request: NextRequest) {
  const actor = await getActor();
  if (!actor) return err('Unauthorized', 401);
  if (!actor.can('settings.edit')) return err('Forbidden', 403);
  if (!process.env.MPESA_SECRET_KEY) return err('MPESA_SECRET_KEY is not set on the server, so credentials cannot be stored safely.', 503);

  const b = await request.json().catch(() => ({}));
  const existing = await prisma.merchantMpesa.findUnique({ where: { merchantId: actor.merchantId } });
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const key = process.env.MPESA_SECRET_KEY;

  const shortcode = text(b.shortcode);
  if (!/^\d{5,7}$/.test(shortcode)) return err('The paybill / store number must be 5 to 7 digits.');
  const partyB = text(b.partyB);
  if (partyB && !/^\d{5,7}$/.test(partyB)) return err('The till number must be 5 to 7 digits.');
  const environment = b.environment === 'production' ? 'production' : 'sandbox';
  const transactionType = b.transactionType === 'CustomerBuyGoodsOnline' ? 'CustomerBuyGoodsOnline' : 'CustomerPayBillOnline';

  const secret = (incoming: unknown, saved?: string) => {
    const v = text(incoming);
    if (v) return encryptSecret(v, key);
    if (saved) return saved;
    return null;
  };
  const consumerKey = secret(b.consumerKey, existing?.consumerKey);
  const consumerSecret = secret(b.consumerSecret, existing?.consumerSecret);
  const passkey = secret(b.passkey, existing?.passkey);
  if (!consumerKey || !consumerSecret || !passkey) return err('Consumer key, consumer secret and passkey are all required the first time.');

  await prisma.merchantMpesa.upsert({
    where: { merchantId: actor.merchantId },
    create: { merchantId: actor.merchantId, enabled: Boolean(b.enabled), environment, shortcode, transactionType, partyB: partyB || null, consumerKey, consumerSecret, passkey },
    update: { enabled: Boolean(b.enabled), environment, shortcode, transactionType, partyB: partyB || null, consumerKey, consumerSecret, passkey },
  });
  return NextResponse.json({ success: true });
}

export const PUT = withAudit(__PUT);
