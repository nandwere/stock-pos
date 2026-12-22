// Server-side page guard: hiding the sidebar link is not enough, people can type the URL.
import { redirect } from 'next/navigation';
import { getActor } from '@/lib/auth';

export default async function Layout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  if (!actor) redirect('/login');
  if (!(actor.isSuperAdmin || actor.role?.isAdmin || actor.can('loyalty.manage'))) redirect('/');
  return <>{children}</>;
}
