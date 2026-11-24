// src/lib/sell-with-us.server.ts
import { prisma } from '@/lib/prisma';
import { SELL_DEFAULTS, type SellWithUsConfig } from '@/lib/sell-with-us';

const KEYS = ['sell_with_us_enabled', 'sell_with_us_title', 'sell_with_us_text', 'sell_with_us_suppliers', 'sell_with_us_merchants'] as const;

/** null when the merchant has not switched the section on. */
export async function getSellWithUsConfig(merchantId: string): Promise<SellWithUsConfig | null> {
  const rows = await prisma.settings.findMany({ where: { merchantId, key: { in: [...KEYS] } }, select: { key: true, value: true } });
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  if (m.sell_with_us_enabled !== 'true') return null;

  const config: SellWithUsConfig = {
    title: m.sell_with_us_title?.trim() || SELL_DEFAULTS.title,
    text: m.sell_with_us_text?.trim() || SELL_DEFAULTS.text,
    suppliers: m.sell_with_us_suppliers !== 'false',
    merchants: m.sell_with_us_merchants !== 'false',
  };
  return config.suppliers || config.merchants ? config : null; // both off = nothing to show
}

export class InquiryError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

/**
 * Turns an application into a Supplier record. If a supplier with that name already exists,
 * the application is linked to it instead of failing (the name is unique per merchant).
 */
export async function convertInquiryToSupplier(merchantId: string, inquiryId: string) {
  const inq = await prisma.sellerInquiry.findFirst({ where: { id: inquiryId, merchantId } });
  if (!inq) throw new InquiryError('Application not found', 404);
  if (inq.supplierId) throw new InquiryError('This application is already linked to a supplier', 409);

  const name = (inq.businessName || inq.name).trim();
  const notes = [`Applied via "Sell with us" (${inq.ref}).`, `Offers: ${inq.offering}`,
    inq.quantity ? `Quantity: ${inq.quantity}` : '', inq.priceNote ? `Price: ${inq.priceNote}` : ''].filter(Boolean).join('\n');

  return prisma.$transaction(async (tx) => {
    const existing = await tx.supplier.findUnique({ where: { merchantId_name: { merchantId, name } } });
    const supplier = existing ?? await tx.supplier.create({
      data: { merchantId, name, phone: inq.phone, email: inq.email, address: inq.location, contactName: inq.businessName ? inq.name : null, notes },
    });
    await tx.sellerInquiry.update({ where: { id: inq.id }, data: { supplierId: supplier.id, status: 'ACCEPTED' } });
    return { supplier, linkedExisting: !!existing };
  });
}
