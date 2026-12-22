import { withAudit } from '@/lib/audit.server';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActor } from '@/lib/auth';
import { parseImageUrl } from '@/lib/image-url';

// Keys stored in the Settings table (everything else is on the Merchant row)
const SETTING_KEYS = [
  'tax_rate', 'tax_name', 'receipt_footer',
  'auto_generate_receipt', 'require_customer_name', 'allow_negative_stock',
  'low_stock_threshold', 'email_notifications', 'sms_notifications',
  'daily_report_email', 'require_password_change', 'session_timeout',
  'two_factor_auth', 'auto_backup', 'backup_frequency', 'price_includes_tax',
  'sell_with_us_enabled', 'sell_with_us_title', 'sell_with_us_text', 'sell_with_us_suppliers', 'sell_with_us_merchants',
];

// ── GET /api/settings ─────────────────────────────────────────────────────────
// Returns a flat object: merchant fields + settings key-value pairs merged together

export async function GET(request: NextRequest) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!actor.can('settings.edit')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  const [merchant, settings] = await Promise.all([
    prisma.merchant.findUnique({
      where: { id: actor.merchantId },
      select: { name: true, phone: true, email: true, address: true, logoUrl: true, currency: true, timezone: true },
    }),
    prisma.settings.findMany({
      where: { merchantId: actor.merchantId },
      select: { key: true, value: true },
    }),
  ]);

  if (!merchant) return NextResponse.json({ error: 'Merchant not found' }, { status: 404 });

  // Flatten settings array into object
  const settingsMap = Object.fromEntries(settings.map(s => [s.key, s.value]));

  return NextResponse.json({ ...merchant, ...settingsMap, viewerRole: actor.role });
}

// ── PUT /api/settings ─────────────────────────────────────────────────────────
// Splits the payload: merchant fields → Merchant table, the rest → Settings table

async function __PUT(request: NextRequest) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  if (!actor.can('settings.edit')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await request.json();

  // Split payload into merchant fields vs settings keys
  const merchantUpdate: Record<string, string> = {};
  const settingsUpserts: { key: string; value: string }[] = [];

  if (typeof body.logoUrl === 'string' && body.logoUrl.trim() !== '') {
    const parsed = parseImageUrl(body.logoUrl);
    if ('error' in parsed) return NextResponse.json({ error: `Logo: ${parsed.error}` }, { status: 400 });
    body.logoUrl = parsed.url;
  }

  for (const [key, value] of Object.entries(body)) {
    if (['name', 'phone', 'email', 'address', 'logoUrl', 'currency', 'timezone'].includes(key)) {
      merchantUpdate[key] = value as string;
    } else if (SETTING_KEYS.includes(key)) {
      settingsUpserts.push({ key, value: value as string });
    }
    // Ignore unknown keys silently
  }

  try {
    await prisma.$transaction([
      // 1. Update merchant row
      prisma.merchant.update({
        where: { id: actor.merchantId },
        data: merchantUpdate,
      }),

      // 2. Upsert each setting key
      ...settingsUpserts.map(({ key, value }) =>
        prisma.settings.upsert({
          where: { merchantId_key: { merchantId: actor.merchantId, key } },
          update: { value },
          create: { merchantId: actor.merchantId, key, value },
        })
      ),
    ]);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('PUT /api/settings', error);
    return NextResponse.json({ error: 'Failed to save settings' }, { status: 500 });
  }
}

export const PUT = withAudit(__PUT);
