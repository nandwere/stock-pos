// GET /api/users/:id/activity — recent things a user did, for the profile page.
// Anyone can read their own; reading someone else's needs users.view.
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActor } from '@/lib/auth';

const kindOf = (action: string): string =>
  action.startsWith('auth.login') ? 'login' :
  action.startsWith('sales') || action.startsWith('float') || action.startsWith('mpesa') ? 'sale' :
  action.startsWith('stock-count') ? 'stock_count' :
  action.startsWith('inventory') || action.startsWith('admin.products') || action.startsWith('categor') ? 'inventory_update' : 'other';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  if (id !== actor.userId && !(actor.isSuperAdmin || actor.role?.isAdmin || actor.can('users.view'))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  const rows = await prisma.auditLog.findMany({
    where: { merchantId: actor.merchantId, userId: id, NOT: { status: 403 } },
    orderBy: { createdAt: 'desc' }, take: 30,
    select: { id: true, action: true, summary: true, createdAt: true },
  });
  return NextResponse.json(rows.map(r => ({ id: r.id, type: kindOf(r.action), description: r.summary, timestamp: r.createdAt })));
}
