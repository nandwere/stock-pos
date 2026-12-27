// GET  /api/float/sessions   → history of float sessions, paginated: ?page=&pageSize= (float.view)
// POST /api/float/sessions   → open the store's float for the day (float.record)
import { withAudit } from '@/lib/audit.server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleError, HttpError } from '@/lib/api-guard';
import { requireFloatActor, floatStoreId } from '@/lib/float.server';
import { round2 } from '@/lib/float';

const money = (v: unknown, label: string) => {
  const n = Number(v);
  if (v === '' || v == null || !Number.isFinite(n) || n < 0) throw new HttpError(400, `${label} must be zero or more.`);
  return round2(n);
};

export async function GET(req: Request) {
  try {
    const a = await requireFloatActor(['float.view']);
    const url = new URL(req.url);
    const storeId = await floatStoreId(a, url.searchParams.get('storeId'));
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    const where = {
      merchantId: a.merchantId, storeId,
      ...(from || to ? { openedAt: { ...(from && { gte: new Date(from) }), ...(to && { lte: new Date(to) }) } } : {}),
    };
    const pageSize = Math.min(Math.max(Math.trunc(Number(url.searchParams.get('pageSize'))) || 10, 1), 100);
    const total = await prisma.floatSession.count({ where });
    const pages = Math.max(Math.ceil(total / pageSize), 1);
    const page = Math.min(Math.max(Math.trunc(Number(url.searchParams.get('page'))) || 1, 1), pages);
    const rows = await prisma.floatSession.findMany({
      where,
      orderBy: [{ openedAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        openedBy: { select: { name: true } }, closedBy: { select: { name: true } },
        _count: { select: { transactions: true } },
      },
    });
    return NextResponse.json({ sessions: rows, total, page, pages, pageSize });
  } catch (e) { return handleError(e); }
}

async function __POST(req: Request) {
  try {
    const a = await requireFloatActor(['float.record']);
    const b = await req.json();
    const storeId = await floatStoreId(a, b.storeId);
    const openingCash = money(b.openingCash, 'Opening cash');
    const openingFloat = money(b.openingFloat, 'Opening float');

    try {
      const session = await prisma.floatSession.create({
        data: { merchantId: a.merchantId, storeId, openedById: a.userId, openingCash, openingFloat },
      });
      return NextResponse.json({ session }, { status: 201 });
    } catch (e: any) {
      // the partial unique index (one OPEN session per store) fired
      if (e?.code === 'P2002') throw new HttpError(409, 'This store already has an open float session.');
      throw e;
    }
  } catch (e) { return handleError(e); }
}

export const POST = withAudit(__POST);
