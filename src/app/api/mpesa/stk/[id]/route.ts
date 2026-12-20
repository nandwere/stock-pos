// GET /api/mpesa/stk/:id — current state of a prompt (POS, repayment, and a merchant's plan payment).
// While it is PENDING and the callback is late, this asks Safaricom directly.
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { refreshPending, stkView } from '@/lib/mpesa.server';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  const stk = await refreshPending(id, session.merchantId);
  if (!stk) return NextResponse.json({ error: 'Payment not found' }, { status: 404 });
  return NextResponse.json(stkView(stk));
}
