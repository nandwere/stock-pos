// src/app/api/expenses/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { ExpenseStatus, ExpenseType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getActor } from '@/lib/auth';
import { canActOnExpense } from '@/lib/expense-guard';

function generateExpenseNumber(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rnd = Math.random().toString(36).substring(2, 5).toUpperCase();
  return `EXP-${ts}-${rnd}`;
}

export const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const parseDate = (s: string | null) => { if (!s) return undefined; const d = new Date(s); return isNaN(d.getTime()) ? null : d; };

export async function GET(request: NextRequest) {
  try {
    const actor = await getActor();
    if (!actor) return bad('Unauthorized', 401);
    // Two tiers: 'expenses.view' sees the whole business; anyone who can raise expenses ('expenses.create',
    // e.g. a cashier) sees only the ones they raised. Neither permission = no access.
    const canViewAll = actor.can('expenses.view');
    if (!canViewAll && !actor.can('expenses.create')) return bad('Forbidden', 403);

    const verdict = canActOnExpense(actor, 'view', {
      userId: '', status: '',
    });
    if (!verdict.ok) return NextResponse.json({ error: verdict.error }, { status: verdict.status });

    const url = new URL(request.url);
    const search = url.searchParams.get('q')?.trim();
    const status = url.searchParams.get('status');
    const type = url.searchParams.get('type');
    const supplierId = url.searchParams.get('supplierId');
    const categoryId = url.searchParams.get('categoryId');
    const start = parseDate(url.searchParams.get('startDate'));
    const end = parseDate(url.searchParams.get('endDate'));
    const take = Math.min(Math.max(Number(url.searchParams.get('take') ?? 20) || 20, 1), 100);
    const skip = Math.max(Number(url.searchParams.get('skip') ?? 0) || 0, 0);

    if (start === null || end === null) return bad('startDate and endDate must be valid dates');
    if (status && !(status in ExpenseStatus)) return bad('Invalid status');
    if (type && !(type in ExpenseType)) return bad('Invalid type');

    const where: any = {
      merchantId: actor.merchantId,
      ...(!canViewAll && { userId: actor.userId }),   // own expenses only
      ...(status && { status }),
      ...(type && { type }),
      ...(supplierId && { supplierId }),
      ...(categoryId && { categoryId }),
      ...((start || end) && {
        expenseDate: { ...(start && { gte: start }), ...(end && { lte: end }) },
      }),
      ...(search && {
        OR: [
          { expenseNumber: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [data, total, summary] = await Promise.all([
      prisma.expense.findMany({
        where,
        orderBy: { expenseDate: 'desc' },
        take, skip,
        include: {
          supplier: { select: { id: true, name: true } },
          category: { select: { id: true, name: true, color: true } },
          user: { select: { id: true, name: true } },
          _count: { select: { items: true, approvals: true } },
        },
      }),
      prisma.expense.count({ where }),
      prisma.expense.aggregate({ where, _sum: { total: true }, _count: true }),
    ]);

    return NextResponse.json({ data, meta: { total, take, skip, totalAmount: Number(summary._sum.total ?? 0), scope: canViewAll ? 'all' : 'own' } });
  } catch (error) {
    console.error('Expenses GET error:', error);
    return bad('Failed to fetch expenses', 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await getActor();
    if (!actor) return bad('Unauthorized', 401);
    if (!actor.can('expenses.create')) return bad('Forbidden', 403);

    const verdict = canActOnExpense(actor, 'submit', {
      userId: '', status: '',
    });
    if (!verdict.ok) return NextResponse.json({ error: verdict.error }, { status: verdict.status });

    const body = await request.json();
    const {
      description, amount, tax = 0, type = 'OPERATIONAL',
      supplierId, categoryId, expenseDate, dueDate,
      paymentMethod, paymentReference, notes,
      isRecurring, recurringDay, tags = [], items = [],
    } = body;

    if (!description || !amount || !expenseDate) return bad('description, amount and expenseDate are required');
    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) return bad('amount must be a positive number');
    if (!Number.isFinite(Number(tax)) || Number(tax) < 0) return bad('tax must be zero or more');
    if (!(type in ExpenseType)) return bad('Invalid type');
    const expenseDateParsed = parseDate(expenseDate);
    const dueDateParsed = parseDate(dueDate ?? null);
    if (!expenseDateParsed) return bad('expenseDate is not a valid date');
    if (dueDateParsed === null) return bad('dueDate is not a valid date');
    if (!Array.isArray(items) || !Array.isArray(tags)) return bad('items and tags must be arrays');
    for (const it of items) {
      if (!it.description || !(Number(it.quantity) > 0) || !(Number(it.unitPrice) >= 0)) {
        return bad('Each line item needs a description, a positive quantity and a unit price');
      }
    }

    // A supplier or category from another business must not be attachable.
    if (supplierId && !(await prisma.supplier.count({ where: { id: supplierId, merchantId: actor.merchantId } }))) {
      return bad('Supplier not found', 404);
    }
    if (categoryId && !(await prisma.expenseCategory.count({ where: { id: categoryId, merchantId: actor.merchantId } }))) {
      return bad('Category not found', 404);
    }

    const total = Math.round((Number(amount) + Number(tax)) * 1000) / 1000;

    const expense = await prisma.expense.create({
      data: {
        merchantId: actor.merchantId,
        userId: actor.userId,
        expenseNumber: generateExpenseNumber(),
        description,
        type,
        status: 'DRAFT',
        amount,
        tax,
        total,
        currency: 'KES',
        expenseDate: expenseDateParsed,
        dueDate: dueDateParsed ?? null,
        supplierId: supplierId || null,
        categoryId: categoryId || null,
        paymentMethod: paymentMethod || null,
        paymentReference: paymentReference || null,
        notes,
        isRecurring: Boolean(isRecurring),
        recurringDay: recurringDay ? Number(recurringDay) : null,
        tags,
        items: items.length > 0 ? {
          create: items.map((item: any) => ({
            description: item.description,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            subtotal: Number(item.quantity) * Number(item.unitPrice),
          })),
        } : undefined,
      },
      include: {
        supplier: { select: { id: true, name: true } },
        category: { select: { id: true, name: true, color: true } },
        items: true,
      },
    });

    return NextResponse.json(expense, { status: 201 });
  } catch (error: any) {
    if (error?.code === 'P2002') return bad('Expense number collision, please retry', 409);
    console.error('Expenses POST error:', error);
    return bad('Failed to create expense', 500);
  }
}