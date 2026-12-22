'use client';

import { useEffect, useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Loader2, RefreshCw, Search } from 'lucide-react';
import { fetchJson } from '@/lib/hooks/fetch-json';

interface Payment {
  id: string; createdAt: string; completedAt: string | null; purpose: string; status: string; amount: number;
  phone: string; accountRef: string; receipt: string | null; resultCode: number | null; resultDesc: string | null;
  startedBy: string | null; store: string | null; recorded: boolean;
}
interface Summary { [status: string]: { count: number; amount: number } }
interface Page { payments: Payment[]; nextCursor: string | null; summary?: Summary | null }

const RANGES = [
  { key: 'today', label: 'Today', days: 0 }, { key: '7d', label: '7 days', days: 7 },
  { key: '30d', label: '30 days', days: 30 }, { key: 'all', label: 'All time', days: -1 },
] as const;
const STATUSES = ['PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'TIMEOUT'];
const PURPOSES: Record<string, string> = { SALE: 'Sale', REPAYMENT: 'Credit repayment', ORDER: 'Online order', INVOICE: 'Subscription' };
const BADGE: Record<string, string> = {
  SUCCESS: 'bg-green-100 text-green-700', PENDING: 'bg-amber-100 text-amber-800', FAILED: 'bg-red-100 text-red-700',
  CANCELLED: 'bg-gray-200 text-gray-700', TIMEOUT: 'bg-gray-200 text-gray-700',
};
const startOfDay = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const kes = (n: number) => `KES ${n.toLocaleString()}`;

export default function MpesaPaymentsPage() {
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [purpose, setPurpose] = useState('');
  const [range, setRange] = useState<(typeof RANGES)[number]['key']>('today');

  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 350); return () => clearTimeout(t); }, [text]);

  const query = useInfiniteQuery({
    queryKey: ['mpesa-payments', q, status, purpose, range],
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams();
      if (q) p.set('q', q); if (status) p.set('status', status); if (purpose) p.set('purpose', purpose);
      const r = RANGES.find(x => x.key === range)!;
      if (r.days >= 0) p.set('from', startOfDay(new Date(Date.now() - r.days * 86_400_000)).toISOString());
      if (pageParam) p.set('cursor', pageParam);
      return fetchJson<Page>(`/api/mpesa/payments?${p}`);
    },
    initialPageParam: '' as string,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    refetchInterval: 15_000,
  });
  const pages = query.data?.pages ?? [];
  const rows = pages.flatMap(p => p.payments);
  const sum = pages[0]?.summary ?? {};
  const total = Object.values(sum).reduce((a, s) => a + s.count, 0);
  const ok = sum.SUCCESS?.count ?? 0;

  // Asking for a prompt's status makes the server query Safaricom for it if it's still pending
  const recheck = useMutation({
    mutationFn: (id: string) => fetchJson(`/api/mpesa/stk/${id}`),
    onSettled: () => qc.invalidateQueries({ queryKey: ['mpesa-payments'] }),
  });

  const field = 'border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500';
  const statusBadge = (p: Payment) => <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${BADGE[p.status] ?? ''}`}>{p.status.charAt(0) + p.status.slice(1).toLowerCase()}</span>;
  const unrecorded = (p: Payment) => p.status === 'SUCCESS' && !p.recorded && p.purpose !== 'INVOICE';

  return (
    <div className="p-3 sm:p-6 space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">M-Pesa payments</h1>
        <p className="text-sm text-gray-500">Every STK prompt sent from the till, the storefront and billing.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Received', value: kes(sum.SUCCESS?.amount ?? 0), sub: `${ok} payment${ok === 1 ? '' : 's'}` },
          { label: 'Waiting', value: String(sum.PENDING?.count ?? 0), sub: kes(sum.PENDING?.amount ?? 0) },
          { label: 'Failed or unanswered', value: String((sum.FAILED?.count ?? 0) + (sum.CANCELLED?.count ?? 0) + (sum.TIMEOUT?.count ?? 0)), sub: 'declined, cancelled, no answer' },
          { label: 'Success rate', value: total ? `${Math.round((ok / total) * 100)}%` : '—', sub: `${total} prompt${total === 1 ? '' : 's'} sent` },
        ].map(c => (
          <div key={c.label} className="bg-white border border-gray-200 rounded-lg p-3 sm:p-4">
            <p className="text-xs text-gray-500">{c.label}</p>
            <p className="text-lg sm:text-xl font-semibold text-gray-900 mt-1">{c.value}</p>
            <p className="text-xs text-gray-400 mt-0.5">{c.sub}</p>
          </div>
        ))}
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          {RANGES.map(r => (
            <button key={r.key} onClick={() => setRange(r.key)}
              className={`px-3 py-1.5 text-sm rounded-full border ${range === r.key ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}>{r.label}</button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={text} onChange={e => setText(e.target.value)} placeholder="Phone, receipt or reference" className={`${field} w-full pl-9`} />
          </div>
          <select value={status} onChange={e => setStatus(e.target.value)} className={field}>
            <option value="">All statuses</option>
            {STATUSES.map(s => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}
          </select>
          <select value={purpose} onChange={e => setPurpose(e.target.value)} className={field}>
            <option value="">All types</option>
            {Object.entries(PURPOSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
      </div>

      {query.isLoading && <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 text-blue-600 animate-spin" /></div>}
      {query.error && <p className="text-sm text-red-600">{(query.error as Error).message}</p>}

      {!query.isLoading && (
        <>
          {/* Phones: cards */}
          <div className="md:hidden space-y-3">
            {rows.map(p => (
              <div key={p.id} className="bg-white border border-gray-200 rounded-xl p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold">{kes(p.amount)}</span>{statusBadge(p)}
                </div>
                <p className="text-sm">{p.phone} <span className="text-gray-400">· {PURPOSES[p.purpose] ?? p.purpose}</span></p>
                {p.receipt && <p className="text-xs font-mono text-gray-600">{p.receipt}</p>}
                {p.status !== 'SUCCESS' && p.resultDesc && <p className="text-xs text-gray-500">{p.resultDesc}</p>}
                {unrecorded(p) && <p className="text-xs text-amber-700 flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> Paid, but no sale recorded against it</p>}
                <div className="flex items-center justify-between text-xs text-gray-400">
                  <span>{new Date(p.createdAt).toLocaleString()}</span>
                  <span>{[p.startedBy, p.store].filter(Boolean).join(' · ')}</span>
                </div>
                {p.status === 'PENDING' && (
                  <button onClick={() => recheck.mutate(p.id)} className="text-sm text-blue-600 font-medium">Check status</button>
                )}
              </div>
            ))}
            {rows.length === 0 && <p className="p-6 text-center text-sm text-gray-500">No payments match these filters.</p>}
          </div>

          {/* Tablets and up: table */}
          <div className="hidden md:block bg-white border border-gray-200 rounded-lg overflow-x-auto">
            <table className="w-full text-sm min-w-[900px]">
              <thead className="bg-gray-50 text-left text-gray-500">
                <tr>
                  <th className="p-3">Time</th><th className="p-3">Type</th><th className="p-3">Phone</th>
                  <th className="p-3 text-right">Amount</th><th className="p-3">Status</th><th className="p-3">Receipt</th>
                  <th className="p-3">Reference</th><th className="p-3">Started by</th><th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map(p => (
                  <tr key={p.id} className="border-t align-top">
                    <td className="p-3 whitespace-nowrap text-gray-600">{new Date(p.createdAt).toLocaleString()}</td>
                    <td className="p-3">{PURPOSES[p.purpose] ?? p.purpose}</td>
                    <td className="p-3 font-mono">{p.phone}</td>
                    <td className="p-3 text-right font-medium whitespace-nowrap">{p.amount.toLocaleString()}</td>
                    <td className="p-3">
                      {statusBadge(p)}
                      {p.status !== 'SUCCESS' && p.status !== 'PENDING' && p.resultDesc && <p className="text-xs text-gray-500 mt-1 max-w-[220px]">{p.resultDesc}</p>}
                      {unrecorded(p) && <p className="text-xs text-amber-700 mt-1 flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5 shrink-0" /> No sale recorded</p>}
                    </td>
                    <td className="p-3 font-mono text-xs">{p.receipt ?? '—'}</td>
                    <td className="p-3 text-gray-600">{p.accountRef}</td>
                    <td className="p-3 text-gray-600">{p.startedBy ?? '—'}{p.store && <span className="block text-xs text-gray-400">{p.store}</span>}</td>
                    <td className="p-3">
                      {p.status === 'PENDING' && (
                        <button onClick={() => recheck.mutate(p.id)} disabled={recheck.isPending && recheck.variables === p.id}
                          className="flex items-center gap-1 text-blue-600 font-medium disabled:opacity-50">
                          <RefreshCw className="w-3.5 h-3.5" /> Check
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={9} className="p-8 text-center text-gray-500">No payments match these filters.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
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
