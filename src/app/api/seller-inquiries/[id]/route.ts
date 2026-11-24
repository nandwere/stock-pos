import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActor } from '@/lib/auth';

const STATUSES = ['NEW', 'CONTACTED', 'ACCEPTED', 'DECLINED'];

// PATCH { status?, internalNotes? }
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!actor.can('suppliers.manage')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const b = await request.json().catch(() => ({}));
  const data: { status?: any; internalNotes?: string | null } = {};
  if ('status' in b) {
    if (!STATUSES.includes(b.status)) return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    data.status = b.status;
  }
  if ('internalNotes' in b) {
    const n = String(b.internalNotes ?? '').slice(0, 2000).trim();
    data.internalNotes = n || null;
  }
  if (Object.keys(data).length === 0) return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });

  const { id } = await params;
  const res = await prisma.sellerInquiry.updateMany({ where: { id, merchantId: actor.merchantId }, data });
  if (res.count === 0) return NextResponse.json({ error: 'Application not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
