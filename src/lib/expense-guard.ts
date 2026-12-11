// src/lib/expense-guard.ts — one place that decides who may do what to an expense.
// Call from EVERY expense route (read one, edit, delete, submit/approve/reject/pay).
//
//   const actor = await getActor();
//   const expense = await prisma.expense.findFirst({ where: { id, merchantId: actor.merchantId } });
//   if (!expense) return 404;
//   const verdict = canActOnExpense(actor, action, expense);
//   if (!verdict.ok) return NextResponse.json({ error: verdict.error }, { status: verdict.status });

export type ExpenseAction = 'view' | 'edit' | 'delete' | 'submit' | 'approve' | 'reject' | 'pay' | 'void';

type Verdict = { ok: true } | { ok: false; status: number; error: string };
const deny = (error: string, status = 403): Verdict => ({ ok: false, status, error });

export function canActOnExpense(
  actor: { userId: string; isSuperAdmin?: boolean; role?: { isAdmin?: boolean }; can: (k: string) => boolean },
  action: ExpenseAction,
  expense: { userId: string; status: string },
): Verdict {
  const own = expense.userId === actor.userId;

  switch (action) {
    case 'view':
      return own || actor.can('expenses.view') ? { ok: true } : deny('Forbidden');

    case 'edit':
      if (!own) return deny('You can only edit your own expenses.');
      if (!['DRAFT', 'REJECTED'].includes(expense.status)) return deny('Only draft or rejected expenses can be edited.', 409);
      return actor.can('expenses.create') ? { ok: true } : deny('Forbidden');

    case 'delete':
      if (!['DRAFT', 'REJECTED'].includes(expense.status)) return deny('Only draft or rejected expenses can be deleted.', 409);
      return (own && actor.can('expenses.create')) || actor.can('expenses.approve') ? { ok: true } : deny('Forbidden');

    case 'submit':
      if (expense.status !== 'DRAFT') return deny('Only draft expenses can be submitted.', 409);
      return own && actor.can('expenses.create') ? { ok: true } : deny('You can only submit your own expenses.');

    case 'approve':
    case 'reject':
      if (!actor.can('expenses.approve')) return deny('You do not have permission to approve expenses.');
      if (expense.status !== 'SUBMITTED') return deny('Only submitted expenses can be approved or rejected.', 409);
      // Separation of duties: nobody signs off their own expense, admins and super admins included.
      // Someone else with 'expenses.approve' has to review it.
      if (own) return deny('You cannot review your own expense. Another approver must do it.');
      return { ok: true };

    case 'pay':
      if (!actor.can('expenses.pay')) return deny('You do not have permission to pay expenses.');
      if (expense.status !== 'APPROVED') return deny('Only approved expenses can be paid.', 409);
      return { ok: true };

    case 'void':
      if (!actor.can('expenses.void')) return deny('You do not have permission to void expenses.');
      if (expense.status === 'PAID') return deny('A paid expense cannot be voided.', 409);
      if (expense.status === 'VOIDED') return deny('This expense is already voided.', 409);
      return { ok: true };

    default:
      return deny('Unknown action.', 400);
  }
}