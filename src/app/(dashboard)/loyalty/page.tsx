'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Gift, Loader2, Search, X, Lock } from 'lucide-react';
import {
  useLoyaltyProgram, useSaveLoyaltyProgram, useLoyaltyCustomers, useAdjustPoints,
  type LoyaltyProgramData, type LoyaltyCustomer,
} from '@/lib/hooks/use-loyalty';
import { ApiError } from '@/lib/hooks/fetch-json';

const kes = (n: number) => `KES ${Math.round(n).toLocaleString('en-KE')}`;

function AdjustModal({ customer, onClose }: { customer: LoyaltyCustomer; onClose: () => void }) {
  const adjust = useAdjustPoints();
  const [points, setPoints] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try { await adjust.mutateAsync({ id: customer.id, points: Number(points), note }); onClose(); }
    catch (err: any) { setError(err.message); }
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <form onSubmit={submit} className="bg-white rounded-2xl shadow-2xl w-full max-w-sm">
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Adjust points</h2>
            <p className="text-sm text-gray-500">{customer.name} · {customer.loyaltyPoints} points now</p>
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-6 space-y-4">
          <label className="block text-sm font-medium text-gray-700">Points to add (use − to remove)
            <input value={points} onChange={e => setPoints(e.target.value)} inputMode="numeric" placeholder="e.g. 50 or -20"
              className="mt-1 w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" autoFocus />
          </label>
          <label className="block text-sm font-medium text-gray-700">Reason
            <input value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Goodwill gesture"
              className="mt-1 w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </label>
          {error && <p className="text-sm text-red-600 font-medium">{error}</p>}
          <button type="submit" disabled={adjust.isPending || !points || note.trim().length < 3}
            className="w-full py-3 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center gap-2">
            {adjust.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Apply adjustment
          </button>
        </div>
      </form>
    </div>
  );
}

function ProgramCard() {
  const { data } = useLoyaltyProgram();
  const save = useSaveLoyaltyProgram();
  const [f, setF] = useState<LoyaltyProgramData | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => { if (data) setF(data); }, [data]);
  if (!f) return null;

  const num = (k: keyof LoyaltyProgramData) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.value === '' ? 0 : Number(e.target.value) });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try { await save.mutateAsync(f!); setMsg({ ok: true, text: 'Saved.' }); }
    catch (err: any) { setMsg({ ok: false, text: err.message }); }
  }

  const earnExample = f.spendPerPoint > 0 ? Math.floor(1000 / f.spendPerPoint) : 0;
  const input = 'mt-1 w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

  return (
    <form onSubmit={submit} className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-gray-900">Program settings</h2>
          <p className="text-sm text-gray-500">Customers are identified by phone number at checkout.</p>
        </div>
        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
          <input type="checkbox" checked={f.isEnabled} onChange={e => setF({ ...f, isEnabled: e.target.checked })} className="w-4 h-4 accent-blue-600" />
          <span className="text-sm font-medium text-gray-700">{f.isEnabled ? 'Enabled' : 'Disabled'}</span>
        </label>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <label className="text-sm font-medium text-gray-700">Spend (KES) to earn 1 point
          <input type="number" min={1} value={f.spendPerPoint} onChange={num('spendPerPoint')} className={input} />
        </label>
        <label className="text-sm font-medium text-gray-700">Value of 1 point (KES)
          <input type="number" min={0.01} step="0.01" value={f.pointValue} onChange={num('pointValue')} className={input} />
        </label>
        <label className="text-sm font-medium text-gray-700">Minimum points to redeem
          <input type="number" min={0} value={f.minRedeemPoints} onChange={num('minRedeemPoints')} className={input} />
        </label>
        <label className="text-sm font-medium text-gray-700">Max % of a sale payable with points
          <input type="number" min={1} max={100} value={f.maxRedeemPercent} onChange={num('maxRedeemPercent')} className={input} />
        </label>
      </div>

      <p className="text-sm text-gray-600 bg-blue-50 border border-blue-100 rounded-lg p-3">
        Example: a KES 1,000 sale earns <strong>{earnExample} points</strong>. Redeeming 100 points takes{' '}
        <strong>{kes(100 * f.pointValue)}</strong> off. Effective reward rate ≈{' '}
        <strong>{f.spendPerPoint > 0 ? ((f.pointValue / f.spendPerPoint) * 100).toFixed(1) : '0'}%</strong> of spend.
      </p>

      <div className="flex items-center gap-3">
        <button type="submit" disabled={save.isPending}
          className="px-5 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:bg-gray-300 inline-flex items-center gap-2">
          {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Save settings
        </button>
        {msg && <span className={`text-sm font-medium ${msg.ok ? 'text-green-600' : 'text-red-600'}`}>{msg.text}</span>}
      </div>
    </form>
  );
}

export default function LoyaltyPage() {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [adjusting, setAdjusting] = useState<LoyaltyCustomer | null>(null);
  const program = useLoyaltyProgram();
  const locked = program.error instanceof ApiError && program.error.code === 'FEATURE_LOCKED';
  const customers = useLoyaltyCustomers(debounced, !!program.data);

  useEffect(() => { const t = setTimeout(() => setDebounced(q), 300); return () => clearTimeout(t); }, [q]);

  if (program.isLoading) return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 text-blue-600 animate-spin" /></div>;

  if (locked) {
    return (
      <div className="p-6 max-w-xl mx-auto text-center space-y-4 py-16">
        <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center mx-auto"><Lock className="w-6 h-6 text-gray-500" /></div>
        <h1 className="text-2xl font-bold text-gray-900">Loyalty points</h1>
        <p className="text-gray-500">{program.error?.message}</p>
        <Link href="/upgrade" className="inline-block px-5 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700">View plans</Link>
      </div>
    );
  }
  if (program.error) return <p className="p-6 text-sm text-red-600">{(program.error as Error).message}</p>;

  const s = customers.data?.summary;
  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center"><Gift className="w-5 h-5" /></div>
        <h1 className="text-2xl font-bold text-gray-900">Loyalty points</h1>
      </div>

      {s && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            ['Customers', s.totalCustomers.toLocaleString()],
            ['With points', s.customersWithPoints.toLocaleString()],
            ['Points outstanding', s.outstandingPoints.toLocaleString()],
            ['Value outstanding', kes(s.liability)],
          ].map(([label, value]) => (
            <div key={label} className="bg-white rounded-xl border border-gray-200 p-4">
              <p className="text-xs text-gray-500">{label}</p>
              <p className="text-xl font-bold text-gray-900 mt-1">{value}</p>
            </div>
          ))}
        </div>
      )}

      <ProgramCard />

      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-gray-900">Customers</h2>
          <div className="relative">
            <Search className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or phone"
              className="pl-9 pr-4 py-2.5 border border-gray-300 rounded-lg text-sm w-64 focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
        </div>

        {customers.isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 text-blue-600 animate-spin" /></div>
        ) : !customers.data?.customers.length ? (
          <p className="text-sm text-gray-500 py-6 text-center">
            {debounced ? 'No customers match your search.' : 'No customers yet. They appear automatically when a sale is made with a phone number.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-500 border-b border-gray-100">
                  <th className="py-2 font-medium">Customer</th><th className="py-2 font-medium">Phone</th>
                  <th className="py-2 font-medium text-right">Points</th><th className="py-2 font-medium text-right">Lifetime</th><th />
                </tr>
              </thead>
              <tbody>
                {customers.data.customers.map(c => (
                  <tr key={c.id} className="border-b border-gray-50 last:border-0">
                    <td className="py-3 font-medium text-gray-900">{c.name}</td>
                    <td className="py-3 text-gray-600 font-mono text-xs">{c.phone}</td>
                    <td className="py-3 text-right font-semibold text-gray-900">{c.loyaltyPoints.toLocaleString()}</td>
                    <td className="py-3 text-right text-gray-500">{c.lifetimePoints.toLocaleString()}</td>
                    <td className="py-3 text-right">
                      <button onClick={() => setAdjusting(c)} className="px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50">Adjust</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {adjusting && <AdjustModal customer={adjusting} onClose={() => setAdjusting(null)} />}
    </div>
  );
}