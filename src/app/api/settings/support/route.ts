// Support contacts (super admin only). GET reads, PUT saves, POST sends a test email to yourself.
import { NextRequest, NextResponse } from 'next/server';
import { withAudit } from '@/lib/audit.server';
import { getActor, getCurrentUser } from '@/lib/auth';
import { sendTestEmail } from '@/lib/email';
import { getSupportContacts, saveSupportContacts, SUPPORT_FIELDS, type SupportContacts } from '@/lib/support-contacts.server';

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function guard() {
  const actor = await getActor();
  if (!actor) return fail('Unauthorized', 401);
  return actor.isSuperAdmin ? null : fail('Forbidden', 403);
}

export async function GET() {
  return (await guard()) ?? NextResponse.json(await getSupportContacts());
}

async function __PUT(request: NextRequest) {
  const denied = await guard();
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (!body) return fail('Invalid request');

  const values = Object.fromEntries(SUPPORT_FIELDS.map((k) => [k, String(body[k] ?? '').trim()])) as SupportContacts;
  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) return fail('Enter a valid support email');
  if (values.phone && !/^\+?[\d\s()-]{7,20}$/.test(values.phone)) return fail('Enter a valid phone number');
  if (values.whatsapp && !/^\d{9,15}$/.test(values.whatsapp.replace(/[\s+()-]/g, ''))) return fail('Enter the WhatsApp number with its country code');
  if (SUPPORT_FIELDS.some((k) => values[k].length > 120)) return fail('Keep each field under 120 characters');

  await saveSupportContacts(values);
  return NextResponse.json(values);
}

async function __POST() {
  const denied = await guard();
  if (denied) return denied;
  const user = await getCurrentUser();
  try {
    await sendTestEmail(user!.email);
    return NextResponse.json({ sentTo: user!.email });
  } catch (e) {
    console.error('[mail] test email failed', e);
    return fail(`Could not send: ${(e as Error).message}`, 502);
  }
}

export const PUT = withAudit(__PUT);
export const POST = withAudit(__POST);
