// GET: the signed-in user's devices. DELETE: sign out every other device.
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { recordAudit } from '@/lib/audit.server';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rows = await prisma.userSession.findMany({
    where: { userId: session.userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { lastSeenAt: 'desc' },
    select: { id: true, device: true, ip: true, createdAt: true, lastSeenAt: true },
  });
  return NextResponse.json({
    sessions: rows.map(r => ({ ...r, current: r.id === session.sid })),
    // Sessions that began before device tracking cannot be listed; they expire on their own within 7 days
    trackedCurrent: !!session.sid,
  });
}

export async function DELETE() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const r = await prisma.userSession.updateMany({
    where: { userId: session.userId, revokedAt: null, ...(session.sid ? { id: { not: session.sid } } : {}) },
    data: { revokedAt: new Date() },
  });
  await recordAudit({ merchantId: session.merchantId, userId: session.userId, action: 'auth.session_revoked', summary: `Signed out ${r.count} other device${r.count === 1 ? '' : 's'}`, entity: 'auth' });
  return NextResponse.json({ success: true, signedOut: r.count });
}
