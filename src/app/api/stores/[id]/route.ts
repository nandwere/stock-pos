import { withAudit } from '@/lib/audit.server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession, handleError, HttpError } from '@/lib/api-guard';
import { requireCapacity } from '@/lib/plan-guard';

// Next 15: params is a Promise. On Next 14 `await params` still works.
async function __PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await requireSession('stores.manage');
    const { id } = await params;
    const b = await req.json();

    const store = await prisma.store.findFirst({ where: { id, merchantId: s.merchantId } });
    if (!store) throw new HttpError(404, 'Store not found.');

    const data: Record<string, unknown> = {};
    if (typeof b.name === 'string') {
      if (b.name.trim().length < 2) throw new HttpError(400, 'Store name is required.');
      data.name = b.name.trim();
    }
    if ('address' in b) data.address = b.address?.trim() || null;
    if ('phone' in b) data.phone = b.phone?.trim() || null;

    if (typeof b.isActive === 'boolean' && b.isActive !== store.isActive) {
      if (!b.isActive) {
        if (store.isDefault) throw new HttpError(400, 'The main store cannot be deactivated.');
        const { _sum } = await prisma.storeStock.aggregate({ where: { storeId: id }, _sum: { quantity: true } });
        if (Number(_sum.quantity ?? 0) > 0) {
          throw new HttpError(409, 'This store still has stock. Move or adjust it to zero first.');
        }
      } else {
        await requireCapacity(s.merchantId, 'stores');   // re-activating counts against the plan
      }
      data.isActive = b.isActive;
    }

    return NextResponse.json(await prisma.store.update({ where: { id }, data }));
  } catch (e) { return handleError(e); }
}

export const PATCH = withAudit(__PATCH);
