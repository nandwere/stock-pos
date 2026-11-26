// prisma/backfill-stores-customers.ts — run ONCE after the migration. Safe to re-run.
import { prisma } from '@/lib/prisma';

export const normalizePhone = (raw: string) => {
  const d = raw.replace(/\D/g, '');
  if (d.startsWith('254')) return d;
  if (d.startsWith('0')) return '254' + d.slice(1);
  if (d.length === 9) return '254' + d;   // 7XXXXXXXX
  return d;
};

async function main() {
  const merchants = await prisma.merchant.findMany({ select: { id: true } });

  for (const { id: merchantId } of merchants) {
    // 1. default store
    let store = await prisma.store.findFirst({ where: { merchantId, isDefault: true } });
    if (!store) store = await prisma.store.create({ data: { merchantId, name: 'Main store', isDefault: true } });

    // 2. stamp existing rows
    const where = { merchantId, storeId: null };
    await prisma.sale.updateMany({ where, data: { storeId: store.id } });
    await prisma.shift.updateMany({ where, data: { storeId: store.id } });
    await prisma.stockAdjustment.updateMany({ where, data: { storeId: store.id } });
    await prisma.stockCount.updateMany({ where, data: { storeId: store.id } });
    await prisma.stockMovement.updateMany({ where, data: { storeId: store.id } });

    // 3. stock per store from the current global figure
    const products = await prisma.product.findMany({ where: { merchantId }, select: { id: true, currentStock: true } });
    await prisma.storeStock.createMany({
      data: products.map(p => ({ storeId: store!.id, productId: p.id, quantity: p.currentStock })),
      skipDuplicates: true,
    });

    // 4. staff -> default store
    const users = await prisma.user.findMany({ where: { merchantId }, select: { id: true } });
    await prisma.userStore.createMany({
      data: users.map(u => ({ userId: u.id, storeId: store!.id })), skipDuplicates: true,
    });

    // 5. customers from credit/named sales (phone is the key)
    const sales = await prisma.sale.findMany({
      where: { merchantId, customerPhone: { not: null }, customerId: null },
      select: { id: true, customerName: true, customerPhone: true },
      orderBy: { createdAt: 'desc' },   // newest name wins
    });
    const byPhone = new Map<string, { name: string; saleIds: string[] }>();
    for (const s of sales) {
      const phone = normalizePhone(s.customerPhone!);
      if (phone.length < 11) continue;                 // skip junk numbers
      const e = byPhone.get(phone) ?? { name: s.customerName || phone, saleIds: [] };
      e.saleIds.push(s.id);
      byPhone.set(phone, e);
    }
    for (const [phone, { name, saleIds }] of byPhone) {
      const c = await prisma.customer.upsert({
        where: { merchantId_phone: { merchantId, phone } },
        create: { merchantId, phone, name }, update: {},
      });
      await prisma.sale.updateMany({ where: { id: { in: saleIds } }, data: { customerId: c.id } });
    }
  }
}
main().finally(() => prisma.$disconnect());