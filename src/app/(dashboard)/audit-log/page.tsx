'use client';

import { useEffect, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Download, Loader2, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { fetchJson } from '@/lib/hooks/fetch-json';

interface Entry {
  id: string; userId: string | null; userName: string | null; action: string; summary: string;
  entity: string | null; entityId: string | null; method: string | null; path: string | null;
  status: number | null; ip: string | null; metadata: any; createdAt: string;
}
interface Page { logs: Entry[]; nextCursor: string | null; users?: { id: string; name: string }[]; entities?: string[] }

const RANGES = [
  { key: 'today', label: 'Today', days: 0 }, { key: '7d', label: '7 days', days: 7 },
  { key: '30d', label: '30 days', days: 30 }, { key: 'all', label: 'All time', days: -1 },
] as const;
const startOfDay = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

function tone(e: Entry) {
  if (e.status === 403 || e.action === 'auth.login_failed') return 'bg-red-100 text-red-700';
  if (e.action.startsWith('auth.')) return 'bg-blue-100 text-blue-700';
  if (e.action.endsWith('.delete') || e.action.endsWith('.void')) return 'bg-amber-100 text-amber-800';
  return 'bg-gray-100 text-gray-700';
}

export default function AuditLogPage() {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [userId, setUserId] = useState('');
  const [entity, setEntity] = useState('');
  const [range, setRange] = useState<(typeof RANGES)[number]['key']>('7d');
  const [denied, setDenied] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 350); return () => clearTimeout(t); }, [text]);

  const params = (extra: Record<string, string> = {}) => {
    const p = new URLSearchParams(extra);
    if (q) p.set('q', q);
    if (userId) p.set('userId', userId);
    if (entity) p.set('entity', entity);
    if (denied) p.set('denied', '1');
    const r = RANGES.find(x => x.key === range)!;
    if (r.days >= 0) p.set('from', startOfDay(new Date(Date.now() - r.days * 86_400_000)).toISOString());
    return p;
  };

  const query = useInfiniteQuery({
    queryKey: ['audit-log', q, userId, entity, range, denied],
    queryFn: ({ pageParam }) => fetchJson<Page>(`/api/audit-logs?${params(pageParam ? { cursor: pageParam } : {})}`),
    initialPageParam: '' as string,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    refetchInterval: 30_000,
  });
  const pages = query.data?.pages ?? [];
  const entries = pages.flatMap(p => p.logs);
  const users = pages[0]?.users ?? [];
  const entities = pages[0]?.entities ?? [];

  const field = 'border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500';

  return (
    <div className="p-3 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Audit log</h1>
          <p className="text-sm text-gray-500">Who changed what, and when. Entries can&apos;t be edited or deleted.</p>
        </div>
        <a href={`/api/audit-logs?${params({ format: 'csv' })}`} className="flex items-center gap-2 px-4 py-2 text-sm font-medium border border-gray-300 rounded-lg bg-white hover:bg-gray-50">
          <Download className="w-4 h-4" /> Export CSV
        </a>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          {RANGES.map(r => (
            <button key={r.key} onClick={() => setRange(r.key)}
              className={`px-3 py-1.5 text-sm rounded-full border ${range === r.key ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}>{r.label}</button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={text} onChange={e => setText(e.target.value)} placeholder="Search entries…" className={`${field} w-full pl-9`} />
          </div>
          <select value={userId} onChange={e => setUserId(e.target.value)} className={field}>
            <option value="">All users</option>
            {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <select value={entity} onChange={e => setEntity(e.target.value)} className={field}>
            <option value="">All areas</option>
            {entities.map(x => <option key={x} value={x}>{x}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm text-gray-700 px-1">
            <input type="checkbox" checked={denied} onChange={e => setDenied(e.target.checked)} className="rounded" />
            Security events only (blocked actions, failed sign-ins)
          </label>
        </div>
      </div>

      {query.isLoading && <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 text-blue-600 animate-spin" /></div>}
      {query.error && <p className="text-sm text-red-600">{(query.error as Error).message}</p>}

      {!query.isLoading && (
        <ul className="bg-white border border-gray-200 rounded-lg divide-y divide-gray-100">
          {entries.map(e => (
            <li key={e.id} className="p-3 sm:p-4">
              <button className="w-full text-left" onClick={() => setOpen(open === e.id ? null : e.id)}>
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 shrink-0 text-gray-400">{e.status === 403 || e.action === 'auth.login_failed' ? <ShieldAlert className="w-5 h-5 text-red-500" /> : <ShieldCheck className="w-5 h-5" />}</div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-gray-900 break-words"><span className="font-medium">{e.userName ?? 'System'}</span> · {e.summary}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                      <span>{new Date(e.createdAt).toLocaleString()}</span>
                      <span className={`px-2 py-0.5 rounded-full font-mono ${tone(e)}`}>{e.action}</span>
                      {e.ip && <span>{e.ip}</span>}
                    </div>
                  </div>
                </div>
              </button>
              {open === e.id && (
                <dl className="mt-3 ml-8 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs text-gray-600">
                  {e.entityId && <><dt className="text-gray-400">Record</dt><dd className="font-mono break-all">{e.entity} / {e.entityId}</dd></>}
                  {e.path && <><dt className="text-gray-400">Request</dt><dd className="font-mono break-all">{e.method} {e.path} → {e.status}</dd></>}
                  {e.metadata && Object.keys(e.metadata).length > 0 && (
                    <><dt className="text-gray-400">Details</dt><dd><pre className="whitespace-pre-wrap break-all bg-gray-50 border border-gray-200 rounded p-2 max-h-64 overflow-auto">{JSON.stringify(e.metadata, null, 2)}</pre></dd></>
                  )}
                </dl>
              )}
            </li>
          ))}
          {entries.length === 0 && <li className="p-8 text-center text-sm text-gray-500">Nothing matches these filters.</li>}
        </ul>
      )}

      {query.hasNextPage && (
        <div className="flex justify-center">
          <button onClick={() => query.fetchNextPage()} disabled={query.isFetchingNextPage}
            className="px-5 py-2 text-sm font-medium border border-gray-300 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-50">
            {query.isFetchingNextPage ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </div>
  );
}
