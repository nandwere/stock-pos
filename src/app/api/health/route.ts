// GET /api/health — used by Docker's healthcheck and the deploy script. 200 only when the app can reach Postgres.
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: 'ok' });
  } catch {
    return NextResponse.json({ status: 'db_unreachable' }, { status: 503 });
  }
}
