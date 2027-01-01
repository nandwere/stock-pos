// src/lib/support-contacts.server.ts — support contact details. Saved in Settings; until then the env value applies.
// A saved empty value wins over env, so a field can be cleared.
import { prisma } from '@/lib/prisma';

const FIELDS = {
  email:    { key: 'support_email',    env: 'SUPPORT_EMAIL' },
  phone:    { key: 'support_phone',    env: 'SUPPORT_PHONE' },
  whatsapp: { key: 'support_whatsapp', env: 'SUPPORT_WHATSAPP' },
  hours:    { key: 'support_hours',    env: 'SUPPORT_HOURS' },
} as const;

export type SupportContacts = Record<keyof typeof FIELDS, string>;
export const SUPPORT_FIELDS = Object.keys(FIELDS) as (keyof SupportContacts)[];

export async function getSupportContacts(): Promise<SupportContacts> {
  const rows = await prisma.platformSetting.findMany({ where: { key: { in: Object.values(FIELDS).map((f) => f.key) } } });
  return Object.fromEntries(SUPPORT_FIELDS.map((name) => {
    const { key, env } = FIELDS[name];
    return [name, rows.find((r) => r.key === key)?.value ?? process.env[env] ?? ''];
  })) as SupportContacts;
}

export async function saveSupportContacts(values: SupportContacts) {
  await prisma.$transaction(SUPPORT_FIELDS.map((name) => {
    const { key } = FIELDS[name];
    return prisma.platformSetting.upsert({ where: { key }, update: { value: values[name] }, create: { key, value: values[name] } });
  }));
}
