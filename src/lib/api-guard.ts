// src/lib/api-guard.ts — the ONLY file you need to adapt to your auth. Every new route goes through it.
import { NextResponse } from 'next/server';
import { planErrorResponse } from '@/lib/plan-guard';
import { getCurrentUser, getSession, hasPermission } from '@/lib/auth';   // ← ADAPT: your real helpers

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export interface Session { userId: string; merchantId: string; isAdmin: boolean }

export async function requireSession(permission?: string): Promise<Session> {
  const session = await getSession();
  if (!session) throw new HttpError(401, 'Unauthorized');
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, 'Unauthorized');

  // ADAPT isAdmin to however your user object marks admins (Role.isAdmin / User.isSuperAdmin).
  const isAdmin = Boolean((user as any).isSuperAdmin || (user as any).role?.isAdmin);

  if (permission && !isAdmin) {
    // ADAPT: replace with your real check, e.g.  if (!(await hasPermission(user, permission))) throw ...
    // Until you do, only admins pass permission-gated routes (safe default).
    throw new HttpError(403, 'You do not have permission to do that.');
  }
  return { userId: user.id, merchantId: session.merchantId, isAdmin };
}

export function handleError(e: unknown) {
  const plan = planErrorResponse(e);
  if (plan) return plan;
  if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
  if ((e as any)?.code === 'P2002') return NextResponse.json({ error: 'That name already exists.' }, { status: 409 });
  if ((e as any)?.name === 'LoyaltyError') return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  console.error(e);
  return NextResponse.json({ error: 'Server error' }, { status: 500 });
}