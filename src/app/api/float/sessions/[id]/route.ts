// GET /api/float/sessions/:id → one session with its transactions and totals.
import { NextResponse } from 'next/server';
import { handleError, HttpError } from '@/lib/api-guard';
import { requireFloatActor, findAccessibleSession, loadSessionSummary } from '@/lib/float.server';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const a = await requireFloatActor(['float.record', 'float.view']);
    const { id } = await params;
    const s = await findAccessibleSession(a, id);
    // attendants (record only) may see the open session; history needs float.view
    if (!a.canView && s.status !== 'OPEN') throw new HttpError(403, 'You do not have permission to do that.');
    return NextResponse.json(await loadSessionSummary(a.merchantId, id));
  } catch (e) { return handleError(e); }
}
