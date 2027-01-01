// src/lib/notify.server.ts — who gets business alerts, and whether the business wants them.
import { prisma } from '@/lib/prisma';

/** Active users of this business who are admins or hold `permission`. */
export async function staffEmails(merchantId: string, permission?: string, excludeUserId?: string): Promise<string[]> {
  const staff = await prisma.user.findMany({
    where: {
      merchantId,
      isActive: true,
      ...(excludeUserId && { id: { not: excludeUserId } }),
      role: { OR: [{ isAdmin: true }, ...(permission ? [{ grants: { some: { permission } } }] : [])] },
    },
    select: { email: true },
  });
  return [...new Set(staff.map((s) => s.email))];
}

/** Notification switches are on unless saved as 'false', matching what Settings shows. */
export async function notificationPrefs(merchantId: string) {
  const rows = await prisma.settings.findMany({
    where: { merchantId, key: { in: ['email_notifications', 'daily_report_email'] } },
  });
  const on = (key: string) => rows.find((r) => r.key === key)?.value !== 'false';
  return { alerts: on('email_notifications'), dailyReport: on('daily_report_email') };
}
