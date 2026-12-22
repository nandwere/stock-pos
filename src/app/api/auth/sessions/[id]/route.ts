// DELETE: sign one of the user's own devices out. Signing out the current one behaves like logout.
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { forgetSession } from '@/lib/sessions.server';
import { recordAudit } from '@/lib/audit.server';

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;

  // userId in the filter: nobody can sign out someone else's device by guessing an id
  const r = await prisma.userSession.updateMany({
    where: { id, userId: session.userId, revokedAt: null }, data: { revokedAt: new Date() },
  });
  if (r.count === 0) return NextResponse.json({ error: 'Device not found' }, { status: 404 });
  forgetSession(id);
  await recordAudit({ merchantId: session.merchantId, userId: session.userId, action: 'auth.session_revoked', summary: id === session.sid ? 'Signed out this device' : 'Signed out another device', entity: 'auth', entityId: id });

  const res = NextResponse.json({ success: true, current: id === session.sid });
  if (id === session.sid) res.cookies.delete('session');
  return res;
}
