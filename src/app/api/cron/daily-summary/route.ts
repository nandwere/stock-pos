// Once a day: yesterday's sales (Daily Sales Report switch) and low stock (Email Notifications switch) to admins.
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { appUrl } from '@/lib/app-url';
import { isCronAuthorized } from '@/lib/cron-auth';
import { sendDailySummaryEmail } from '@/lib/email';
import { notificationPrefs, staffEmails } from '@/lib/notify.server';
import { addDays, todayIn, zonedDayStart } from '@/lib/reports/dates';

export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const merchants = await prisma.merchant.findMany({
    where: { isActive: true },
    select: { id: true, name: true, currency: true, timezone: true },
  });
  const results = { sent: 0, skipped: 0, failed: 0 };

  for (const m of merchants) {
    try {
      const prefs = await notificationPrefs(m.id);
      const today = todayIn(m.timezone);
      const date = addDays(today, -1);

      const sales = prefs.dailyReport
        ? await prisma.sale.aggregate({
            where: { merchantId: m.id, createdAt: { gte: zonedDayStart(date, m.timezone), lt: zonedDayStart(today, m.timezone) } },
            _count: true,
            _sum: { total: true },
          })
        : null;

      // Same rule as the Inventory screen: stock at or below the product's reorder level
      const where = { merchantId: m.id, isActive: true, isService: false, currentStock: { lte: prisma.product.fields.reorderLevel } };
      const [lowStockTotal, low] = prefs.alerts
        ? await Promise.all([
            prisma.product.count({ where }),
            prisma.product.findMany({ where, orderBy: { currentStock: 'asc' }, take: 20, select: { name: true, currentStock: true, reorderLevel: true } }),
          ])
        : [0, []];

      // Nothing to report: send nothing
      const to = sales?._count || lowStockTotal ? await staffEmails(m.id) : [];
      if (to.length === 0) { results.skipped++; continue; }

      await sendDailySummaryEmail(to, {
        businessName: m.name,
        date,
        sales: sales ? { count: sales._count, total: `${m.currency} ${Number(sales._sum.total ?? 0).toLocaleString('en-KE')}` } : null,
        lowStock: low.map((p) => ({ name: p.name, stock: String(Number(p.currentStock)), reorder: String(Number(p.reorderLevel)) })),
        lowStockTotal,
        url: appUrl() || undefined,
      });
      results.sent++;
    } catch (err) {
      console.error(`[daily-summary] failed for merchant ${m.id}`, err);
      results.failed++;
    }
  }
  return NextResponse.json(results);
}
