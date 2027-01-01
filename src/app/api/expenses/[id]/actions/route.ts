import { withAudit } from '@/lib/audit.server';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActor } from '@/lib/auth';
import { canActOnExpense } from '@/lib/expense-guard';
import { notifyExpense } from '@/lib/expense-notify.server';
import { resolveStoreId, StoreAccessError } from '@/lib/store-access';

async function __POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { action, comment, paymentMethod, paymentReference, storeId } = await request.json();


  const expense = await prisma.expense.findFirst({
    where: { id: (await params).id, merchantId: actor.merchantId },
  });
  if (!expense) return NextResponse.json({ error: 'Expense not found' }, { status: 404 });

  const verdict = canActOnExpense(actor, action, expense);
  if (!verdict.ok) return NextResponse.json({ error: verdict.error }, { status: verdict.status });

  switch (action) {

    case 'submit': {
      if (expense.status !== 'DRAFT')
        return NextResponse.json({ error: 'Only DRAFT expenses can be submitted' }, { status: 400 });
      const submitted = await prisma.expense.update({
        where: { id: expense.id },
        data: { status: 'SUBMITTED' },
      });
      void notifyExpense(expense.id, 'submit', actor.userId);
      return NextResponse.json(submitted);
    }

    case 'approve': {
      if (expense.status !== 'SUBMITTED')
        return NextResponse.json({ error: 'Only SUBMITTED expenses can be approved' }, { status: 400 });

      const [updated] = await prisma.$transaction([
        prisma.expense.update({
          where: { id: (await params).id },
          data: { status: 'APPROVED' },
        }),
        prisma.expenseApproval.create({
          data: {
            expenseId: (await params).id,
            approverId: actor.userId,
            status: 'APPROVED',
            comment,
            decidedAt: new Date(),
          },
        }),
      ]);
      void notifyExpense(expense.id, 'approve', actor.userId, comment);
      return NextResponse.json(updated);
    }

    case 'reject': {
      if (!['SUBMITTED', 'APPROVED'].includes(expense.status))
        return NextResponse.json({ error: 'Cannot reject this expense' }, { status: 400 });

      const [updated] = await prisma.$transaction([
        prisma.expense.update({
          where: { id: (await params).id },
          data: { status: 'REJECTED' },
        }),
        prisma.expenseApproval.create({
          data: {
            expenseId: (await params).id,
            approverId: actor.userId,
            status: 'REJECTED',
            comment,
            decidedAt: new Date(),
          },
        }),
      ]);
      void notifyExpense(expense.id, 'reject', actor.userId, comment);
      return NextResponse.json(updated);
    }

    case 'pay': {
      if (expense.status !== 'APPROVED')
        return NextResponse.json({ error: 'Only APPROVED expenses can be marked as paid' }, { status: 400 });
      if (!paymentMethod)
        return NextResponse.json({ error: 'paymentMethod is required' }, { status: 400 });

      // A cash expense comes out of one store's drawer, so say which. That is what lets the float session for that
      // store subtract it from the expected cash instead of showing it as an unexplained shortage.
      let paidFromStore: string | null = storeId || expense.storeId || null;
      if (paymentMethod === 'CASH' && !paidFromStore)
        return NextResponse.json({ error: 'Choose which store\'s till the cash came from.' }, { status: 400 });
      if (paidFromStore) {
        try {
          paidFromStore = await resolveStoreId({
            merchantId: actor.merchantId, userId: actor.userId,
            isAdmin: Boolean(actor.isSuperAdmin || actor.role?.isAdmin), requested: paidFromStore,
          });
        } catch (e) {
          if (e instanceof StoreAccessError) return NextResponse.json({ error: e.message }, { status: e.status });
          throw e;
        }
      }

      const paid = await prisma.expense.update({
          where: { id: (await params).id },
          data: {
            status: 'PAID',
            paidAt: new Date(),
            paymentMethod,
            paymentReference: paymentReference || null,
            storeId: paidFromStore,
          },
        });
      void notifyExpense(expense.id, 'pay', actor.userId);
      return NextResponse.json(paid);
    }

    case 'void': {
      if (expense.status === 'PAID')
        return NextResponse.json({ error: 'Cannot void a paid expense' }, { status: 400 });

      return NextResponse.json(
        await prisma.expense.update({
          where: { id: (await params).id },
          data: { status: 'VOIDED' },
        })
      );
    }

    default:
      return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
  }
}

export const POST = withAudit(__POST);
