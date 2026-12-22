// src/lib/sessions.server.ts — server-side record of each sign-in, so devices can be listed and revoked.
import { headers } from 'next/headers';
import { prisma } from '@/lib/prisma';

/** "Chrome on Windows" from a User-Agent string. Deliberately small: it is a label, not analytics. */
export function describeDevice(ua: string | null | undefined): string {
  if (!ua) return 'Unknown device';
  const browser =
    /Edg\//.test(ua) ? 'Edge' :
    /OPR\/|Opera/.test(ua) ? 'Opera' :
    /SamsungBrowser/.test(ua) ? 'Samsung Internet' :
    /Firefox\/|FxiOS/.test(ua) ? 'Firefox' :
    /Chrome\/|CriOS/.test(ua) ? 'Chrome' :
    /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os =
    /Android/.test(ua) ? 'Android' :
    /iPhone/.test(ua) ? 'iPhone' :
    /iPad/.test(ua) ? 'iPad' :
    /Windows/.test(ua) ? 'Windows' :
    /Mac OS X|Macintosh/.test(ua) ? 'Mac' :
    /CrOS/.test(ua) ? 'ChromeOS' :
    /Linux/.test(ua) ? 'Linux' : 'Unknown OS';
  return `${browser} on ${os}`;
}

/** Called when a sign-in succeeds. Returns the id that goes into the session cookie. */
export async function createSessionRecord(userId: string, merchantId: string, expiresAt: Date): Promise<string | null> {
  try {
    let ua: string | null = null;
    let ip: string | null = null;
    try {
      const h = await headers();
      ua = h.get('user-agent');
      ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || null;
    } catch { /* not in a request context */ }

    const row = await prisma.userSession.create({
      data: { userId, merchantId, device: describeDevice(ua), userAgent: ua?.slice(0, 300) ?? null, ip, expiresAt },
      select: { id: true },
    });

    // Housekeeping: forget sessions that expired, or were signed out over a month ago
    const monthAgo = new Date(Date.now() - 30 * 86_400_000);
    prisma.userSession.deleteMany({
      where: { userId, OR: [{ expiresAt: { lt: new Date() } }, { revokedAt: { lt: monthAgo } }] },
    }).catch(() => { });

    return row.id;
  } catch (e) {
    // Never block signing in because the device log failed
    console.error('[sessions] could not record session:', e);
    return null;
  }
}

const TOUCH_EVERY_MS = 5 * 60_000;
const memo = new Map<string, { ok: boolean; at: number }>();

/**
 * Is this session still valid (exists, not signed out, not expired)?
 * cacheMs > 0 lets the middleware skip the database on every page navigation; API calls pass 0.
 */
export async function isSessionActive(sid: string, cacheMs = 0): Promise<boolean> {
  if (cacheMs > 0) {
    const hit = memo.get(sid);
    if (hit && Date.now() - hit.at < cacheMs) return hit.ok;
  }
  const row = await prisma.userSession.findUnique({
    where: { id: sid }, select: { revokedAt: true, expiresAt: true, lastSeenAt: true },
  });
  const ok = !!row && !row.revokedAt && row.expiresAt > new Date();
  if (cacheMs > 0) {
    if (memo.size > 5000) memo.clear();
    memo.set(sid, { ok, at: Date.now() });
  }
  if (ok && Date.now() - row!.lastSeenAt.getTime() > TOUCH_EVERY_MS) {
    prisma.userSession.update({ where: { id: sid }, data: { lastSeenAt: new Date() } }).catch(() => { });
  }
  return ok;
}

export function forgetSession(sid: string) { memo.delete(sid); }
