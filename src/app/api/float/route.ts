// GET /api/float?storeId=…  → the store's open float session (if any) and the last closing balances.
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleError } from '@/lib/api-guard';
import { requireFloatActor, floatStoreId, loadSessionSummary } from '@/lib/float.server';

export async function GET(req: Request) {
  try {
    const a = await requireFloatActor(['float.record', 'float.view']);
    const storeId = await floatStoreId(a, new URL(req.url).searchParams.get('storeId'));

    const open = await prisma.floatSession.findFirst({ where: { merchantId: a.merchantId, storeId, status: 'OPEN' }, select: { id: true } });
    const [current, lastClosed] = await Promise.all([
      open ? loadSessionSummary(a.merchantId, open.id) : null,
      prisma.floatSession.findFirst({
        where: { merchantId: a.merchantId, storeId, status: 'CLOSED' }, orderBy: { closedAt: 'desc' },
        select: { id: true, closedAt: true, closingCash: true, closingFloat: true },
      }),
    ]);
    return NextResponse.json({
      storeId, current, lastClosed,
      can: { record: a.canRecord, view: a.canView, manage: a.canManage },
    });
  } catch (e) { return handleError(e); }
}
