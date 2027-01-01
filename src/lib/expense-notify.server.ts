// src/lib/expense-notify.server.ts — emails for expense status changes. Never throws: mail must not break the action.
//   submit                → admins and approvers (not the person who raised it)
//   approve / reject / pay → the person who raised it (unless they did it themselves)
import { prisma } from '@/lib/prisma';
import { appUrl } from '@/lib/app-url';
import { sendExpenseEmail } from '@/lib/email';
import { notificationPrefs, staffEmails } from '@/lib/notify.server';

const COPY = {
  submit:  { word: 'needs approval', intro: 'An expense was submitted and is waiting for approval.' },
  approve: { word: 'approved',       intro: 'Your expense was approved.' },
  reject:  { word: 'rejected',       intro: 'Your expense was rejected.' },
  pay:     { word: 'paid',           intro: 'Your expense was marked as paid.' },
};

export async function notifyExpense(expenseId: string, action: keyof typeof COPY, actorId: string, comment?: string) {
  try {
    const e = await prisma.expense.findUnique({
      where: { id: expenseId },
      include: {
        user: { select: { id: true, name: true, email: true, isActive: true } },
        merchant: { select: { name: true } },
      },
    });
    if (!e || !(await notificationPrefs(e.merchantId)).alerts) return;

    const to = action === 'submit'
      ? await staffEmails(e.merchantId, 'expenses.approve', e.userId)
      : e.user.isActive && e.user.id !== actorId ? [e.user.email] : [];

    const amount = `${e.currency} ${Number(e.total).toLocaleString('en-KE')}`;
    const base = appUrl();
    await sendExpenseEmail(to, {
      businessName: e.merchant.name,
      subject: `Expense ${e.expenseNumber} ${COPY[action].word}: ${amount}`,
      intro: COPY[action].intro,
      number: e.expenseNumber,
      description: e.description,
      amount,
      raisedBy: e.user.name,
      comment,
      url: base ? `${base}/expenses/${e.id}` : undefined,
    });
  } catch (err) {
    console.error(`[expense] ${action} email failed`, err);
  }
}
