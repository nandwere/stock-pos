// src/lib/audit.server.ts — the audit trail.
//   withAudit(handler)  wraps an API route handler: when it succeeds (or is refused with 403) and someone is
//                       signed in, one row is written describing who did what.
//   recordAudit(...)    for events that are not a plain API call (sign-in, sign-out, password changes).
// Writing the log can never break the request: every failure here is swallowed and printed.
import { headers } from 'next/headers';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

export interface AuditInput {
  merchantId?: string | null;
  userId?: string | null;
  userName?: string | null;
  action: string;
  summary: string;
  entity?: string | null;
  entityId?: string | null;
  method?: string | null;
  path?: string | null;
  status?: number | null;
  metadata?: unknown;
}

async function requestIp(): Promise<string | null> {
  try {
    const h = await headers();
    return h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || null;
  } catch { return null; }
}

export async function recordAudit(i: AuditInput): Promise<void> {
  try {
    // Keep a copy of the name as it was at the time, so the entry still reads right after a rename or removal
    let userName = i.userName ?? null;
    if (!userName && i.userId) userName = (await prisma.user.findUnique({ where: { id: i.userId }, select: { name: true } }))?.name ?? null;
    await prisma.auditLog.create({
      data: {
        merchantId: i.merchantId ?? null, userId: i.userId ?? null, userName,
        action: i.action, summary: i.summary.slice(0, 300),
        entity: i.entity ?? null, entityId: i.entityId ?? null,
        method: i.method ?? null, path: i.path ?? null, status: i.status ?? null,
        ip: await requestIp(), metadata: (i.metadata ?? undefined) as any,
      },
    });
  } catch (e) {
    console.error('[audit] could not write entry:', e);
  }
}

// ── turning a request into a readable entry ─────────────────────────────────
const SENSITIVE = ['password', 'passkey', 'secret', 'token', 'consumerkey', 'apikey', 'authorization'];
const SENSITIVE_EXACT = ['pin', 'otp', 'code', 'cvv'];

function redact(v: any, depth = 0): any {
  if (v == null || typeof v !== 'object') return v;
  if (depth > 4) return '[nested]';
  if (Array.isArray(v)) return v.slice(0, 50).map(x => redact(x, depth + 1));
  const out: Record<string, any> = {};
  for (const [k, val] of Object.entries(v)) {
    const lk = k.toLowerCase();
    out[k] = SENSITIVE.some(s => lk.includes(s)) || SENSITIVE_EXACT.includes(lk) ? '[redacted]' : redact(val, depth + 1);
  }
  return out;
}
function compact(body: any) {
  if (body == null) return undefined;
  const r = redact(body);
  const text = JSON.stringify(r);
  return text.length <= 4000 ? r : { truncated: true, keys: Object.keys(body).slice(0, 40) };
}

const ID_LIKE = /^(?:[a-z0-9]{20,}|[0-9a-f]{8}-[0-9a-f-]{27})$/i;
const REF_KEYS = ['saleNumber', 'orderNumber', 'invoiceNumber', 'receiptNumber', 'number', 'name', 'title', 'email', 'sku', 'slug'];
function pickRef(...sources: any[]): string | undefined {
  for (let o of sources) {
    // unwrap { sale: {...} } style envelopes
    if (o && typeof o === 'object' && !Array.isArray(o)) {
      const keys = Object.keys(o);
      if (keys.length === 1 && o[keys[0]] && typeof o[keys[0]] === 'object') o = o[keys[0]];
      for (const k of REF_KEYS) if (typeof o?.[k] === 'string' && o[k]) return String(o[k]).slice(0, 80);
    }
  }
}
const idOf = (o: any): string | undefined => {
  if (o && typeof o === 'object') { const x = o.id ?? (Object.keys(o).length === 1 ? o[Object.keys(o)[0]]?.id : undefined); if (typeof x === 'string') return x; }
};
const singular = (s: string) => s.replace(/ies$/, 'y').replace(/s$/, '');
const PAST: Record<string, string> = { create: 'Created', update: 'Updated', delete: 'Deleted', void: 'Voided', repay: 'Recorded repayment on', adjust: 'Adjusted', close: 'Closed', confirm: 'Confirmed', cancel: 'Cancelled', approve: 'Approved', reject: 'Rejected' };

function describe(method: string, pathname: string, body: any, resJson: any, status: number) {
  const segs = pathname.replace(/^\/api\//, '').split('/').filter(Boolean);
  if (segs[0] === 'admin') segs.shift();
  const resource = segs[0] ?? 'unknown';
  const rest = segs.slice(1);
  const pathId = rest.find(s => ID_LIKE.test(s));
  const sub = rest.filter(s => !ID_LIKE.test(s)).join('.');

  let verb = method === 'POST' ? (pathId ? (sub || 'update') : 'create') : method === 'DELETE' ? 'delete' : 'update';
  if (method === 'POST' && !pathId && sub) verb = `${sub}.create`;
  if (typeof body?.action === 'string' && /^[a-z_-]{3,20}$/i.test(body.action)) verb = body.action.toLowerCase();
  if (sub === 'status' && typeof body?.status === 'string') verb = String(body.status).toLowerCase();

  const label = singular((sub && !pathId ? `${resource} ${sub}` : resource).replace(/[-_.]/g, ' '));
  const ref = pickRef(body, resJson);
  const entityId = pathId ?? idOf(resJson);
  const action = `${resource}${sub && !verb.startsWith(sub) ? '.' + sub : ''}.${verb.replace(/\.create$/, '')}`.replace(/\.create\.create$/, '.create');
  const verbWord = PAST[verb.split('.')[0]] ?? `Ran “${verb}” on`;
  const summary = status === 403
    ? `Blocked: no permission to ${verb.split('.')[0]} ${label}`
    : `${verbWord} ${label}${ref ? ` ${ref}` : ''}`;
  return { action, summary, entity: resource, entityId };
}

/**
 * Wrap a mutating route handler. Same signature in, same response out.
 * Only signed-in requests are recorded; refusals (403) are kept because they are worth seeing.
 */
export function withAudit<T extends (req: any, ctx?: any) => Promise<Response>>(handler: T): T {
  return (async (req: Request, ctx?: any) => {
    let body: any;
    try {
      if ((req.headers.get('content-type') || '').includes('application/json')) {
        const text = await req.clone().text();
        if (text.length <= 200_000) body = JSON.parse(text);
      }
    } catch { /* not JSON, or unreadable: the handler will deal with it */ }

    const res = await handler(req, ctx);

    if (res.status < 400 || res.status === 403) {
      try {
        const session = await getSession();
        if (session) {
          let resJson: any;
          if (res.status < 400 && (res.headers.get('content-type') || '').includes('application/json')) {
            try { const t = await res.clone().text(); if (t.length <= 200_000) resJson = JSON.parse(t); } catch { }
          }
          const url = new URL(req.url);
          const d = describe(req.method, url.pathname, body, resJson, res.status);
          await recordAudit({
            merchantId: session.merchantId, userId: session.userId,
            ...d, method: req.method, path: url.pathname, status: res.status,
            metadata: { body: compact(body) },
          });
        }
      } catch (e) { console.error('[audit] wrapper failed:', e); }
    }
    return res;
  }) as T;
}
