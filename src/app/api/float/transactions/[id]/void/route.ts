// POST /api/float/transactions/:id/void { reason } — manager only; only while the session is still open.
import { withAudit } from '@/lib/audit.server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleError, HttpError } from '@/lib/api-guard';
import { requireFloatActor, findAccessibleSession } from '@/lib/float.server';

async function __POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const a = await requireFloatActor(['float.manage']);
    const { id } = await params;
    const { reason } = await req.json();
    const why = typeof reason === 'string' ? reason.trim() : '';
    if (why.length < 3) throw new HttpError(400, 'Give a reason for voiding this transaction.');

    const txn = await prisma.agentTransaction.findFirst({ where: { id, merchantId: a.merchantId } });
    if (!txn) throw new HttpError(404, 'Transaction not found.');
    const session = await findAccessibleSession(a, txn.sessionId);
    if (session.status !== 'OPEN') throw new HttpError(409, 'The float session is closed, so this can no longer be changed.');
    if (txn.voidedAt) throw new HttpError(409, 'Already voided.');

    // voided rows keep their reference, which would block re-entry of the corrected one, so free it up
    const done = await prisma.agentTransaction.updateMany({
      where: { id, merchantId: a.merchantId, voidedAt: null },
      data: { voidedAt: new Date(), voidedById: a.userId, voidReason: why, reference: null,
              notes: [txn.notes, txn.reference ? `Voided ref: ${txn.reference}` : null].filter(Boolean).join(' · ') || null },
    });
    if (done.count === 0) throw new HttpError(409, 'Already voided.');
    return NextResponse.json({ ok: true });
  } catch (e) { return handleError(e); }
}

export const POST = withAudit(__POST);
