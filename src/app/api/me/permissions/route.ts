// GET /api/me/permissions — what the signed-in user may do, for hiding UI. (Skip if you already have an equivalent.)
// This only controls what is SHOWN. Every API route must still enforce permissions itself.
import { NextResponse } from 'next/server';
import { getActor } from '@/lib/auth';

export async function GET() {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({
    userId: actor.userId,
    isAdmin: Boolean(actor.isSuperAdmin || actor.role?.isAdmin),
    permissions: [...actor.permissions],
  });
}