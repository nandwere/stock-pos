// Server-side page guard: the audit trail is for administrators only.
import { redirect } from 'next/navigation';
import { getActor } from '@/lib/auth';

export default async function Layout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  if (!actor) redirect('/login');
  if (!(actor.isSuperAdmin || actor.role?.isAdmin)) redirect('/');
  return <>{children}</>;
}
