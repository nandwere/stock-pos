// GET /api/audit-logs — the business's audit trail. Admins only.
//   ?q=text &userId= &entity= &from=ISO &to=ISO &denied=1 &limit=50 &cursor=<id> &format=csv
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession, handleError, HttpError } from '@/lib/api-guard';

const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export async function GET(request: NextRequest) {
  try {
    const s = await requireSession();
    if (!s.isAdmin) throw new HttpError(403, 'Only administrators can view the audit log.');

    const sp = request.nextUrl.searchParams;
    const csv = sp.get('format') === 'csv';
    const limit = csv ? 5000 : Math.min(Math.max(Number(sp.get('limit')) || 50, 1), 200);

    const where: any = { merchantId: s.merchantId };
    const q = sp.get('q')?.trim();
    if (q) where.OR = [
      { summary: { contains: q, mode: 'insensitive' } },
      { userName: { contains: q, mode: 'insensitive' } },
      { action: { contains: q, mode: 'insensitive' } },
      { entityId: q },
    ];
    if (sp.get('userId')) where.userId = sp.get('userId');
    if (sp.get('entity')) where.entity = sp.get('entity');
    if (sp.get('denied') === '1') where.OR = undefined, where.AND = [{ OR: [{ status: 403 }, { action: 'auth.login_failed' }] }, ...(q ? [{ OR: [{ summary: { contains: q, mode: 'insensitive' } }, { userName: { contains: q, mode: 'insensitive' } }] }] : [])];
    const from = sp.get('from'), to = sp.get('to');
    if (from || to) where.createdAt = { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) };

    const cursor = sp.get('cursor');
    const rows = await prisma.auditLog.findMany({
      where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > limit;
    const logs = hasMore ? rows.slice(0, limit) : rows;

    if (csv) {
      const head = ['Time', 'User', 'Action', 'Summary', 'Entity', 'Entity ID', 'Status', 'IP'];
      const lines = logs.map(l => [l.createdAt.toISOString(), l.userName, l.action, l.summary, l.entity, l.entityId, l.status, l.ip].map(csvCell).join(','));
      return new NextResponse([head.join(','), ...lines].join('\n'), {
        headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="audit-log-${new Date().toISOString().slice(0, 10)}.csv"` },
      });
    }

    const [users, entities] = cursor ? [undefined, undefined] : await Promise.all([
      prisma.user.findMany({ where: { merchantId: s.merchantId }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      prisma.auditLog.groupBy({ by: ['entity'], where: { merchantId: s.merchantId, entity: { not: null } }, orderBy: { entity: 'asc' } }),
    ]);
    return NextResponse.json({
      logs, nextCursor: hasMore ? logs[logs.length - 1].id : null,
      users, entities: entities?.map(e => e.entity),
    });
  } catch (e) { return handleError(e); }
}
