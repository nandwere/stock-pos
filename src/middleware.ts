// middleware.ts
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { verifyToken } from '@/lib/auth';
import type { Feature } from './lib/plans';
import { getMerchantAccess } from './lib/plans.server';
import { isSessionActive } from './lib/sessions.server';

export const runtime = 'nodejs';

// ── Merchant resolution ────────────────────────────────────────────
// Which business a visitor is signing in to, decided by the address they used. Set in the server's .env:
//   HOST_SLUGS=pos.example.com=baraka,demo.example.com=demo     (host=slug, comma separated)
//   DEFAULT_MERCHANT_SLUG=baraka                               (any other host; also what a bare "localhost" gets)
// Moving to a new domain only means editing these lines; no rebuild needed.
// LEGACY_HOST_SLUGS is the old built-in list, used only while HOST_SLUGS is unset so nothing changes the day this
// ships. Once HOST_SLUGS is set in .env, delete it.
const LEGACY_HOST_SLUGS: Record<string, string> = {
  'stockpos.work.gd': 'baraka',
  'www.stockpos.work.gd': 'baraka',
  'demo.stockpos.work.gd': 'demo',
};
function hostSlugs(): Record<string, string> {
  const raw = process.env.HOST_SLUGS;
  if (!raw) return LEGACY_HOST_SLUGS;
  const map: Record<string, string> = {};
  for (const pair of raw.split(',')) {
    const [host, slug] = pair.split('=').map(x => x?.trim().toLowerCase());
    if (host && slug) map[host] = slug;
  }
  return map;
}
const defaultSlug = () => (process.env.DEFAULT_MERCHANT_SLUG || 'baraka').trim().toLowerCase();

// Map routes → required feature (null = no feature gate, just auth)
const FEATURE_GATES: Record<string, Feature> = {
  '/reports': 'reports',
  '/shifts': 'shifts',
  '/float': 'shifts',
  '/stock-count': 'reports',
  '/inventory/export': 'exports',
  '/settings/users': 'multi_user',
  '/api/': 'api_access', // all API routes require API access feature
  '/inventory/stock-adjustments': 'stock_adjustments',
  '/sales': 'sales',
  '/pos': 'sales',
};

// Hosts that show the marketing landing page at "/" to signed-out visitors, e.g.
// LANDING_HOSTS=stockpos.work.gd,www.stockpos.work.gd ("*" = every host). Unset = off:
// "/" then keeps sending signed-out visitors to the sign-in page. The page is always at /home.
function isLandingHost(request: NextRequest): boolean {
  const hosts = (process.env.LANDING_HOSTS ?? '').toLowerCase().split(',').map(h => h.trim()).filter(Boolean);
  if (hosts.length === 0) return false;
  const hostname = (request.headers.get('x-forwarded-host') ?? request.nextUrl.hostname).toLowerCase().split(':')[0];
  return hosts.includes('*') || hosts.includes(hostname);
}

function resolveMerchantSlug(request: NextRequest): string {
  const hostname = (request.headers.get('x-forwarded-host') ?? request.nextUrl.hostname).split(',')[0].trim().toLowerCase().split(':')[0];
  return hostSlugs()[hostname] ?? defaultSlug();
}

// Behind nginx the container only knows itself as HOSTNAME:PORT (e.g. localhost:3000), so request.url points there.
// Redirects built from it send visitors to localhost, and a rewrite built from it is treated as an EXTERNAL site and
// proxied (this is what returned a 500 for signed-out visitors on "/"). Build URLs from what the visitor actually used.
function publicUrl(path: string, request: NextRequest): URL {
  const host = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? request.nextUrl.host).split(',')[0].trim();
  const proto = (request.headers.get('x-forwarded-proto') ?? request.nextUrl.protocol.replace(':', '')).split(',')[0].trim();
  return new URL(path, `${proto}://${host}`);
}

// ── Route classification ───────────────────────────────────────────
// /support and /terms are public and, unlike the auth pages, stay reachable when signed in
const PUBLIC_ROUTES = ['/login', '/signup', '/forgot-password', '/reset-password', '/change-password', '/store', '/support', '/terms', '/home', '/robots.txt', '/sitemap.xml'];
const AUTH_ROUTES = ['/login', '/signup', '/forgot-password', '/reset-password', '/change-password'];

// ── Middleware ─────────────────────────────────────────────────────
export async function middleware(request: NextRequest) {
  // console.log('All headers:', Object.fromEntries(request.headers));

  const { pathname } = request.nextUrl;
  const slug = resolveMerchantSlug(request);

  const PUBLIC_API_ROUTES = ['/api/storefront'];

  // API routes — only stamp the slug, skip all auth/redirect logic
  if (pathname.startsWith('/api')) {
    if (PUBLIC_API_ROUTES.some(route => pathname.startsWith(route))) {
      return withSlug(NextResponse.next());
    }
    const response = NextResponse.next();
    response.headers.set('x-merchant-slug', slug);
    return response;
  }

  // Helper: attach the slug header to any outgoing response
  function withSlug(response: NextResponse) {
    response.headers.set('x-merchant-slug', slug);
    return response;
  }

  // Public routes — still stamp the slug so the login API can read it
  if (PUBLIC_ROUTES.some(route => pathname.startsWith(route))) {
    return withSlug(NextResponse.next());
  }

  const token = request.cookies.get('session')?.value;

  // Signed-out visitor on a landing host: show the marketing page at "/"
  if (pathname === '/' && !token && isLandingHost(request)) {
    return withSlug(NextResponse.rewrite(publicUrl('/home', request)));
  }

  // No token → redirect to login
  if (!token) {
    const loginUrl = publicUrl('/login', request);
    loginUrl.searchParams.set('redirect', pathname);
    return withSlug(NextResponse.redirect(loginUrl));
  }

  // Only an unreadable/expired TOKEN means "signed out". Anything else going wrong below must
  // never clear the cookie: that is what made sign-in appear to "bounce back to /login" when the
  // plan lookup failed (for example a database that is missing a new column), with nothing logged.
  let payload: Awaited<ReturnType<typeof verifyToken>> = null;
  try {
    payload = await verifyToken(token);
  } catch {
    payload = null;
  }

  // Expired or invalid payload → clear cookie, redirect to login
  if (!payload || new Date(payload.expiresAt) < new Date()) {
    const loginUrl = publicUrl('/login', request);
    loginUrl.searchParams.set('redirect', pathname);
    const response = NextResponse.redirect(loginUrl);
    response.cookies.delete('session');
    return withSlug(response);
  }

  // Signed out remotely (Settings → Devices)? Checked at most every 10s per device here;
  // API routes check on every request. Fail open: a lookup problem must not lock everyone out.
  if (payload.sid) {
    let active = true;
    try { active = await isSessionActive(payload.sid, 10_000); } catch (err) { console.error('[middleware] session check failed:', err); }
    if (!active) {
      const loginUrl = publicUrl('/login', request);
      loginUrl.searchParams.set('redirect', pathname);
      const response = NextResponse.redirect(loginUrl);
      response.cookies.delete('session');
      return withSlug(response);
    }
  }

  // Already authenticated → bounce away from auth routes (e.g. /login)
  if (AUTH_ROUTES.some(route => pathname.startsWith(route))) {
    return withSlug(NextResponse.redirect(publicUrl('/', request)));
  }

  const requiredFeature = Object.entries(FEATURE_GATES).find(([route]) =>
    pathname.startsWith(route)
  )?.[1];

  // Plan is read live (short cache), not from the JWT: the token's plan is set at login,
  // so it would be stale after any upgrade.
  let access: Awaited<ReturnType<typeof getMerchantAccess>> = null;
  let planLookupFailed = false;
  try {
    access = await getMerchantAccess(payload.merchantId);
  } catch (err) {
    // Fail open and say so loudly: a plan-lookup problem must not lock everyone out of the app.
    // (The API routes re-check plan features themselves.)
    planLookupFailed = true;
    console.error('[middleware] plan lookup failed, letting the request through:', err);
  }

  // Super admins are never plan-gated
  if (requiredFeature && !payload.isSuperAdmin && !planLookupFailed && !access?.plan.features.includes(requiredFeature)) {
    return withSlug(NextResponse.redirect(publicUrl('/upgrade', request)));
  }

  // All good — pass through with slug + user context headers
  const response = NextResponse.next();
  response.headers.set('x-merchant-slug', slug);
  response.headers.set('x-user-id', payload.userId);
  response.headers.set('x-user-role', payload.role.id);
  response.headers.set('x-merchant-plan', access?.plan.key ?? '');
  return response;
}

export const config = {
  matcher: [
    /*
     * Run on everything EXCEPT:
     * - _next/static, _next/image (Next.js internals)
     * - favicon.ico, public folder (static files)
     * API routes ARE included so x-merchant-slug gets stamped on them
     */
    '/((?!_next/static|_next/image|favicon.ico|public).*)',
  ],
};