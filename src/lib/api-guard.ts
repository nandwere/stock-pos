// src/lib/api-guard.ts — every new route goes through this. Uses your getActor() / actor.can().
import { NextResponse } from 'next/server';
import { getActor } from '@/lib/auth';
import { planErrorResponse } from '@/lib/plan-gate';

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export interface Session { userId: string; merchantId: string; isAdmin: boolean }

export async function requireSession(permission?: string): Promise<Session> {
  const actor = await getActor();
  if (!actor) throw new HttpError(401, 'Unauthorized');
  if (permission && !actor.can(permission)) throw new HttpError(403, 'You do not have permission to do that.');
  return {
    userId: actor.userId,
    merchantId: actor.merchantId,
    isAdmin: Boolean(actor.isSuperAdmin || actor.role?.isAdmin),
  };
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