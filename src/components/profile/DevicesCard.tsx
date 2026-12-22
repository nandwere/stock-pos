'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Laptop, Smartphone, Tablet, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import { fetchJson } from '@/lib/hooks/fetch-json';

interface DeviceRow { id: string; device: string | null; ip: string | null; createdAt: string; lastSeenAt: string; current: boolean }
interface DevicesData { sessions: DeviceRow[]; trackedCurrent: boolean }

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}
function DeviceIcon({ name }: { name: string }) {
  const c = 'w-5 h-5';
  if (/iPad/.test(name)) return <Tablet className={c} />;
  if (/Android|iPhone/.test(name)) return <Smartphone className={c} />;
  return <Laptop className={c} />;
}

export function DevicesCard() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ['devices'],
    queryFn: () => fetchJson<DevicesData>('/api/auth/sessions'),
    refetchInterval: 30_000,
    retry: false,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['devices'] });
  const signOut = useMutation({
    mutationFn: async (id: string) => {
      const r = await fetchJson<{ current: boolean }>(`/api/auth/sessions/${id}`, { method: 'DELETE' });
      if (r.current) window.location.href = '/login';
    },
    onSuccess: refresh,
  });
  const signOutOthers = useMutation({
    mutationFn: () => fetchJson('/api/auth/sessions', { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const others = data?.sessions.filter(s => !s.current) ?? [];
  const failed = (signOut.error || signOutOthers.error) as Error | null;

  return (
    <div className="bg-white rounded-lg shadow border border-gray-200">
      <div className="p-4 sm:p-6 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-gray-600" />
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Signed-in devices</h3>
            <p className="text-sm text-gray-500">Places where your account is signed in. Sign out any you don&apos;t recognise.</p>
          </div>
        </div>
        {others.length > 0 && (
          <button
            onClick={() => { if (confirm(`Sign out ${others.length} other device${others.length === 1 ? '' : 's'}?`)) signOutOthers.mutate(); }}
            disabled={signOutOthers.isPending}
            className="px-4 py-2 text-sm font-medium text-red-600 border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50"
          >
            {signOutOthers.isPending ? 'Signing out…' : 'Sign out all other devices'}
          </button>
        )}
      </div>

      <div className="p-4 sm:p-6">
        {isLoading && <div className="flex justify-center py-6"><Loader2 className="w-6 h-6 text-blue-600 animate-spin" /></div>}
        {error && <p className="text-sm text-red-600">{(error as Error).message}</p>}
        {failed && <p className="text-sm text-red-600 mb-3">{failed.message}</p>}

        {data && (
          <ul className="divide-y divide-gray-100">
            {data.sessions.map(s => (
              <li key={s.id} className="py-3 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-gray-100 text-gray-600 flex items-center justify-center shrink-0">
                  <DeviceIcon name={s.device ?? ''} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-gray-900 truncate">
                    {s.device ?? 'Unknown device'}
                    {s.current && <span className="ml-2 px-2 py-0.5 text-xs rounded-full bg-green-100 text-green-700 font-medium">This device</span>}
                  </p>
                  <p className="text-xs text-gray-500 truncate">
                    {s.ip ? `${s.ip} · ` : ''}{s.current ? 'Active now' : `Last active ${ago(s.lastSeenAt)}`} · Signed in {new Date(s.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <button
                  onClick={() => {
                    if (!s.current || confirm('Sign out of this device? You will need to sign in again.')) signOut.mutate(s.id);
                  }}
                  disabled={signOut.isPending && signOut.variables === s.id}
                  className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-50"
                >
                  <LogOut className="w-4 h-4" /> Sign out
                </button>
              </li>
            ))}
            {data.sessions.length === 0 && <li className="py-3 text-sm text-gray-500">No other devices are tracked yet.</li>}
          </ul>
        )}

        {data && !data.trackedCurrent && (
          <p className="mt-3 text-xs text-gray-500">
            You signed in before device tracking was added, so this device isn&apos;t listed. Sign out and back in once to see it here.
          </p>
        )}
      </div>
    </div>
  );
}
