import { withAudit } from '@/lib/audit.server';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActor } from '@/lib/auth';
import { bad } from '../route';
import { canActOnExpense } from '@/lib/expense-guard';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return bad('Unauthorized', 401);
  if (!actor.can('expenses.view') && !actor.can('expenses.create')) return bad('Forbidden', 403);

  const expense = await prisma.expense.findFirst({
    where: { id: (await params).id, merchantId: actor.merchantId },
    include: {
      supplier: { select: { id: true, name: true, email: true, phone: true } },
      category: { select: { id: true, name: true, color: true } },
      user: { select: { id: true, name: true } },
      items: true,
      approvals: {
        include: { approver: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
  if (!expense) return NextResponse.json({ error: 'Expense not found' }, { status: 404 });

  const verdict = canActOnExpense(actor, 'view', { userId: expense.userId, status: expense.status });
  if (!verdict.ok) return NextResponse.json({ error: verdict.error }, { status: verdict.status });

  // What THIS viewer may do, so the page only offers buttons that will work.
  const can = {
    edit: canActOnExpense(actor, 'edit', expense).ok,
    submit: canActOnExpense(actor, 'submit', expense).ok,
    approve: canActOnExpense(actor, 'approve', expense).ok,
    pay: canActOnExpense(actor, 'pay', expense).ok,
    void: canActOnExpense(actor, 'void', expense).ok,
    isOwn: expense.userId === actor.userId,
  };
  return NextResponse.json({ ...expense, can });
}

async function __PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return bad('Unauthorized', 401);
  if (!actor.can('expenses.create')) return bad('Forbidden', 403);

  const expense = await prisma.expense.findFirst({
    where: { id: (await params).id, merchantId: actor.merchantId },
  });
  if (!expense) return NextResponse.json({ error: 'Expense not found' }, { status: 404 });

  const verdict = canActOnExpense(actor, 'edit', expense);
  if (!verdict.ok) return NextResponse.json({ error: verdict.error }, { status: verdict.status });

  if (!['DRAFT', 'REJECTED'].includes(expense.status))
    return NextResponse.json({ error: 'Only DRAFT or REJECTED expenses can be edited' }, { status: 400 });

  const body = await request.json();
  const { items, ...data } = body;

  // The till that will pay it must be one of this business's stores.
  if (data.storeId) {
    const ok = await prisma.store.count({ where: { id: data.storeId, merchantId: actor.merchantId } });
    if (!ok) return bad('Store not found', 404);
  } else if ('storeId' in data) {
    data.storeId = null;
  }

  const updated = await prisma.expense.update({
    where: { id: (await params).id },
    data: {
      ...data,
      ...(data.expenseDate && { expenseDate: new Date(data.expenseDate) }),
      ...(data.dueDate && { dueDate: new Date(data.dueDate) }),
      // Recalculate total if amount or tax changed
      ...(data.amount !== undefined && {
        total: Number(data.amount) + Number(data.tax ?? expense.tax),
      }),
      // Replace items if provided
      ...(items && {
        items: {
          deleteMany: {},
          create: items.map((item: any) => ({
            description: item.description,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            subtotal: Number(item.quantity) * Number(item.unitPrice),
          })),
        },
      }),
    },
    include: { supplier: true, category: true, items: true },
  });

  return NextResponse.json(updated);
}

async function __DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return bad('Unauthorized', 401);

  const expense = await prisma.expense.findFirst({
    where: { id: (await params).id, merchantId: actor.merchantId },
  });
  if (!expense) return NextResponse.json({ error: 'Expense not found' }, { status: 404 });

  const verdict = canActOnExpense(actor, 'delete', expense);
  if (!verdict.ok) return NextResponse.json({ error: verdict.error }, { status: verdict.status });

  await prisma.expense.delete({ where: { id: expense.id } });
  return new NextResponse(null, { status: 204 });
}

export const PATCH = withAudit(__PATCH);
export const DELETE = withAudit(__DELETE);
