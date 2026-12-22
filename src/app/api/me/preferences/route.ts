// The user's appearance, stored on the account so it follows them to every device.
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

const THEMES = ['light', 'dark', 'auto'];
const SIZES = ['small', 'medium', 'large'];

function clean(input: any): Record<string, string> {
  const out: Record<string, string> = {};
  if (THEMES.includes(input?.theme)) out.theme = input.theme;
  if (SIZES.includes(input?.fontSize)) out.fontSize = input.fontSize;
  if (typeof input?.primary === 'string' && /^#[0-9a-fA-F]{6}$/.test(input.primary)) out.primary = input.primary.toLowerCase();
  return out;
}

export async function GET() {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const row = await prisma.user.findUnique({ where: { id: me.id }, select: { preferences: true } });
  return NextResponse.json({ preferences: clean(row?.preferences) });
}

export async function PUT(request: Request) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const patch = clean(body);
  if (Object.keys(patch).length === 0) return NextResponse.json({ error: 'Nothing valid to save' }, { status: 400 });

  const row = await prisma.user.findUnique({ where: { id: me.id }, select: { preferences: true } });
  const merged = { ...clean(row?.preferences), ...patch };
  await prisma.user.update({ where: { id: me.id }, data: { preferences: merged } });
  return NextResponse.json({ preferences: merged });
}
