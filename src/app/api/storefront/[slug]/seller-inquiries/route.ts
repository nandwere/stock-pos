import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { normalisePhone, validateInquiry } from '@/lib/sell-with-us';
import { getSellWithUsConfig } from '@/lib/sell-with-us.server';
import { nextNumber, platformDetails } from '@/lib/billing.server';
import { sendSellerInquiryAckEmail, sendSellerInquiryEmail } from '@/lib/email';

const s = (v: unknown) => String(v ?? '').trim();

// POST /api/storefront/:slug/seller-inquiries — public "Sell with us" application
export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  if (!rateLimit(`sell:${clientIp(request)}`, 5, 3_600_000)) {
    return NextResponse.json({ error: 'You have sent several applications already. Please try again later.' }, { status: 429 });
  }
  const b = await request.json().catch(() => null);
  if (!b) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });

  // Honeypot: people never fill this in. Pretend it worked.
  if (s(b.website)) return NextResponse.json({ ok: true, ref: 'SEL-RECEIVED' });

  const merchant = await prisma.merchant.findUnique({
    where: { slug },
    select: { id: true, name: true, email: true, isActive: true, storefrontEnabled: true, storefrontEmail: true },
  });
  const config = merchant && merchant.isActive && merchant.storefrontEnabled ? await getSellWithUsConfig(merchant.id) : null;
  if (!merchant || !config || !config.suppliers) {
    return NextResponse.json({ error: 'This store is not taking applications right now.' }, { status: 404 });
  }

  const input = {
    name: s(b.name), phone: s(b.phone), email: s(b.email).toLowerCase(), businessName: s(b.businessName), location: s(b.location),
    offering: s(b.offering), quantity: s(b.quantity), priceNote: s(b.priceNote), message: s(b.message), consent: b.consent === true,
  };
  const problem = validateInquiry(input);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  // One application per phone number every 5 minutes with the same content, and 3 a day: stops double-taps and spam
  const phoneKey = normalisePhone(input.phone);
  if (!rateLimit(`sell-phone:${merchant.id}:${phoneKey}`, 3, 86_400_000)) {
    return NextResponse.json({ error: 'We already have several applications from this number today.' }, { status: 429 });
  }
  const dup = await prisma.sellerInquiry.findFirst({
    where: { merchantId: merchant.id, phone: input.phone, offering: input.offering, createdAt: { gte: new Date(Date.now() - 5 * 60_000) } },
    select: { ref: true },
  });
  if (dup) return NextResponse.json({ ok: true, ref: dup.ref });

  const created = await prisma.$transaction(async (tx) => {
    const ref = await nextNumber(tx, 'SEL', merchant.id);
    return tx.sellerInquiry.create({
      data: {
        merchantId: merchant.id, ref, name: input.name, phone: input.phone, email: input.email || null,
        businessName: input.businessName || null, location: input.location, offering: input.offering,
        quantity: input.quantity || null, priceNote: input.priceNote || null, message: input.message || null,
      },
    });
  });

  // Best effort: the application is already saved and shows in the dashboard
  const inbox = merchant.storefrontEmail || merchant.email;
  sendSellerInquiryEmail(inbox, { storeName: merchant.name, ref: created.ref, ...input, dashboardUrl: `${platformDetails().appUrl}/seller-requests` })
    .catch((e) => console.error('[sell-with-us] merchant email failed', e));
  if (input.email) {
    sendSellerInquiryAckEmail(input.email, { storeName: merchant.name, name: input.name, ref: created.ref })
      .catch((e) => console.error('[sell-with-us] acknowledgement email failed', e));
  }

  return NextResponse.json({ ok: true, ref: created.ref }, { status: 201 });
}
