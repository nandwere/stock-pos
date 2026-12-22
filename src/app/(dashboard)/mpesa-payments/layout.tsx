// Server-side page guard: same permission as the API behind it.
import { redirect } from 'next/navigation';
import { getActor } from '@/lib/auth';

export default async function Layout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  if (!actor) redirect('/login');
  if (!(actor.isSuperAdmin || actor.role?.isAdmin || actor.can('reports.view'))) redirect('/');
  return <>{children}</>;
}
