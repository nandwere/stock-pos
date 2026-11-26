// scripts/reconcile-stock.ts — checks Product.currentStock == sum of its StoreStock rows.
// Run: npx tsx scripts/reconcile-stock.ts          (report only)
//      npx tsx scripts/reconcile-stock.ts --fix    (set Product.currentStock to the store sum)
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const fix = process.argv.includes('--fix');
  const sums = await prisma.storeStock.groupBy({ by: ['productId'], _sum: { quantity: true } });
  const sumById = new Map(sums.map(s => [s.productId, Number(s._sum.quantity ?? 0)]));

  const products = await prisma.product.findMany({
    where: { isService: false }, select: { id: true, merchantId: true, name: true, currentStock: true },
  });

  let bad = 0;
  for (const p of products) {
    const stores = sumById.get(p.id) ?? 0;
    const total = Number(p.currentStock);
    if (Math.abs(stores - total) > 0.0005) {
      bad++;
      console.log(`MISMATCH ${p.name} (${p.id}): Product.currentStock=${total}, sum of stores=${stores}`);
      if (fix) await prisma.product.update({ where: { id: p.id }, data: { currentStock: stores } });
    }
  }
  console.log(bad === 0 ? 'All products reconcile.' : `${bad} mismatch(es)${fix ? ' fixed.' : '. Re-run with --fix to correct.'}`);
}
main().finally(() => prisma.$disconnect());