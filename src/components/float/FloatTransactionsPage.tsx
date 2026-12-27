'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { useResolvedStore, StoreSwitcher } from '@/components/StoreSwitcher';
import { Pager } from '@/components/float/Pager';
import { useFloatTxns } from '@/lib/hooks/use-float';
import { TXN_GROUPS, TXN_LABELS } from '@/lib/float';
import { addDays, todayIn } from '@/lib/reports/dates';
import { formatCurrency } from '@/lib/utils';

const field = 'px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500';
const NO_FILTERS = { from: '', to: '', type: '', userId: '', status: '', q: '' };

const signed = (n: number) => `${n > 0 ? '+' : ''}${formatCurrency(n)}`;

export function FloatTransactionsPage() {
  const { storeId } = useResolvedStore();
  const [filters, setFilters] = useState(NO_FILTERS); // empty dates = today
  const [page, setPage] = useState(1);
  const { data, isLoading, error } = useFloatTxns(storeId, { ...filters, page: String(page) });

  // any filter change starts again at page 1
  const set = (patch: Partial<typeof NO_FILTERS>) => { setFilters(f => ({ ...f, ...patch })); setPage(1); };

  const tz = data?.tz ?? 'Africa/Nairobi';
  const today = todayIn(tz);
  const from = filters.from || data?.from || today;
  const to = filters.to || data?.to || today;
  const presets = [
    { label: 'Today', from: today, to: today },
    { label: 'Yesterday', from: addDays(today, -1), to: addDays(today, -1) },
    { label: 'Last 7 days', from: addDays(today, -6), to: today },
    { label: 'Last 30 days', from: addDays(today, -29), to: today },
  ];
  const when = (d: string) =>
    new Date(d).toLocaleString('en-KE', { timeZone: tz, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <Link href="/float" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"><ArrowLeft className="w-4 h-4" /> M-Pesa Float</Link>
          <h1 className="text-2xl font-bold text-gray-900">Float transactions</h1>
        </div>
        <StoreSwitcher onSwitched={() => set({ userId: '' })} />
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
        {data?.canView && (
          <div className="flex flex-wrap gap-2">
            {presets.map(p => (
              <button key={p.label} type="button" onClick={() => set({ from: p.from, to: p.to, userId: '' })}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border ${p.from === from && p.to === to ? 'bg-blue-50 border-blue-600 text-blue-700' : 'border-gray-300 text-gray-600 hover:bg-gray-50'}`}>
                {p.label}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-end gap-3">
          {data?.canView && (
            <>
              <label className="flex flex-col gap-1 text-xs text-gray-500">From
                <input type="date" className={field} value={from} max={to} onChange={e => e.target.value && set({ from: e.target.value, to, userId: '' })} />
              </label>
              <label className="flex flex-col gap-1 text-xs text-gray-500">To
                <input type="date" className={field} value={to} min={from} onChange={e => e.target.value && set({ from, to: e.target.value, userId: '' })} />
              </label>
            </>
          )}
          <label className="flex flex-col gap-1 text-xs text-gray-500">Type
            <select className={field} value={filters.type} onChange={e => set({ type: e.target.value })}>
              <option value="">All types</option>
              {TXN_GROUPS.map(g => (
                <optgroup key={g.label} label={g.label}>{g.types.map(t => <option key={t} value={t}>{TXN_LABELS[t]}</option>)}</optgroup>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-gray-500">Attendant
            <select className={field} value={filters.userId} onChange={e => set({ userId: e.target.value })}>
              <option value="">Everyone</option>
              {data?.users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-gray-500">Status
            <select className={field} value={filters.status} onChange={e => set({ status: e.target.value })}>
              <option value="">All</option>
              <option value="active">Active</option>
              <option value="voided">Voided</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-gray-500 flex-1 min-w-[12rem]">Search
            <input className={field} placeholder="Reference, phone or note" value={filters.q} onChange={e => set({ q: e.target.value })} />
          </label>
          <button type="button" onClick={() => set(NO_FILTERS)} className="px-3 py-2 text-sm text-blue-600 hover:underline">Reset</button>
        </div>
        {data && !data.canView && <p className="text-xs text-gray-400">Showing today only. Earlier days need permission to view float history.</p>}
      </div>

      {isLoading || !storeId ? <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
        : error ? <p className="text-sm text-red-600">{(error as Error).message}</p>
        : data && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {[
                ['Deposits', formatCurrency(data.totals.deposits)],
                ['Withdrawals', formatCurrency(data.totals.withdrawals)],
                ['Commission', formatCurrency(data.totals.commission)],
                ['Net cash movement', signed(data.totals.cashDelta)],
                ['Net float movement', signed(data.totals.floatDelta)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-gray-200 bg-white p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</p>
                  <p className="mt-1 text-lg font-bold text-gray-900 break-words">{value}</p>
                </div>
              ))}
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-5">
              {data.transactions.length === 0 ? <p className="text-sm text-gray-500">No transactions match these filters.</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs text-gray-500 border-b">
                      <tr><th className="py-2 pr-3">Time</th><th className="pr-3">Type</th><th className="pr-3 text-right">Amount</th><th className="pr-3">Reference</th><th className="pr-3">Phone</th><th className="pr-3">By</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                      {data.transactions.map(t => (
                        <tr key={t.id} className={`border-b border-gray-100 ${t.voidedAt ? 'text-gray-400' : ''}`}>
                          <td className="py-2 pr-3 whitespace-nowrap">{when(t.createdAt)}</td>
                          <td className="pr-3">{TXN_LABELS[t.type]}{t.notes && <span className="block text-xs text-gray-400">{t.notes}</span>}</td>
                          <td className={`pr-3 text-right font-medium whitespace-nowrap ${t.voidedAt ? 'line-through' : ''}`}>{formatCurrency(Number(t.amount))}</td>
                          <td className="pr-3 font-mono text-xs">{t.reference ?? '—'}</td>
                          <td className="pr-3">{t.customerPhone ?? '—'}</td>
                          <td className="pr-3">{t.user.name}</td>
                          <td>{t.voidedAt ? <span title={t.voidReason ?? undefined}>Voided{t.voidReason ? `: ${t.voidReason}` : ''}</span> : 'Active'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <Pager {...data} onPage={setPage} />
            </div>
          </>
        )}
    </div>
  );
}
