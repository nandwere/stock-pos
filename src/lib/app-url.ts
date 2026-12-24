// src/lib/app-url.ts — the ONE place that knows the public address of this installation.
// Changing domain = change APP_URL in the server's .env and restart. Nothing else in the code names a domain.
// APP_BASE_URL is the older name for the same thing and still works.

/** Public https address with no trailing slash, e.g. "https://pos.example.com". "" when not configured. */
export function appUrl(): string {
  return (process.env.APP_URL || process.env.APP_BASE_URL || '').trim().replace(/\/+$/, '');
}

/** Where the app reaches itself (scheduled jobs): the container's own port when set, else the public address. */
export function internalAppUrl(): string {
  return (process.env.INTERNAL_APP_URL || '').trim().replace(/\/+$/, '') || appUrl() || 'http://127.0.0.1:3000';
}
