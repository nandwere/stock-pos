// prisma/seed-plans.ts — run once: npx tsx prisma/seed-plans.ts
// WARNING: `update` overwrites price/limits/features of these four keys. If you've tuned
// them in /plans already, delete the `update` block (or remove the plans you've edited).
import { prisma } from '@/lib/prisma';

const ALL = ['sales','inventory','stock_adjustments','returns','reports','customer_credit',
             'loyalty','multi_user','shifts','exports','audit_logs','api_access'];

const plans = [
  { key: 'FREE', name: 'Free', description: 'For individuals getting started', price: 0, contactOnly: false,
    maxProducts: 50, maxUsers: 1, maxStores: 1, features: ['sales','inventory'], color: 'gray', isDefault: true, sortOrder: 0 },
  { key: 'STARTER', name: 'Starter', description: 'For small shops', price: 999, contactOnly: false,
    maxProducts: 500, maxUsers: 3, maxStores: 1, features: ['sales','inventory','stock_adjustments','returns','reports','multi_user'],
    color: 'blue', isPopular: true, sortOrder: 1 },
  { key: 'GROWTH', name: 'Growth', description: 'For growing businesses', price: 2499, contactOnly: false,
    maxProducts: null, maxUsers: 10, maxStores: 3,
    features: ['sales','inventory','stock_adjustments','returns','reports','multi_user','customer_credit','loyalty','shifts','exports'],
    color: 'purple', sortOrder: 2 },
  { key: 'ENTERPRISE', name: 'Enterprise', description: 'For large operations', price: 0, contactOnly: true,
    maxProducts: null, maxUsers: null, maxStores: null, features: ALL, color: 'amber', sortOrder: 3 },
];

async function main() {
  for (const p of plans) {
    await prisma.plan.upsert({ where: { key: p.key }, create: p, update: p });
  }
}
main().finally(() => prisma.$disconnect());