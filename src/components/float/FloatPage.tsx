'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Smartphone, Banknote, Landmark, Loader2, Lock, Unlock, Ban, AlertTriangle, CheckCircle2, List } from 'lucide-react';
import { Pager } from '@/components/float/Pager';
import { useResolvedStore, StoreSwitcher } from '@/components/StoreSwitcher';
import {
  useFloat, useFloatHistory, useOpenFloat, useCloseFloat, useRecordTxn, useVoidTxn,
  type FloatSummary, type FloatState,
} from '@/lib/hooks/use-float';
import { ApiError } from '@/lib/hooks/fetch-json';
import {
  TXN_GROUPS, TXN_LABELS, TXN_HINTS, TXN_EFFECT, NEEDS_REFERENCE, NEEDS_PHONE, BANK_TYPES,
  type AgentTxnType, variance, round2,
} from '@/lib/float';
import { formatCurrency } from '@/lib/utils';

const input = 'w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';
const kes = (n: number | string | null | undefined) => formatCurrency(Number(n ?? 0));
const time = (d: string) => new Date(d).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' });
const dateTime = (d: string) => new Date(d).toLocaleString('en-KE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

function Money({ label, value, tone }: { label: string; value: number | string; tone?: 'bad' | 'ok' }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${tone === 'bad' ? 'text-red-600' : tone === 'ok' ? 'text-green-600' : 'text-gray-900'}`}>{kes(value)}</p>
    </div>
  );
}

function VarianceBadge({ v }: { v: number }) {
  if (v === 0) return <span className="inline-flex items-center gap-1 text-green-600 text-sm"><CheckCircle2 className="w-4 h-4" /> Balanced</span>;
  return <span className="inline-flex items-center gap-1 text-red-600 text-sm"><AlertTriangle className="w-4 h-4" /> {v < 0 ? 'Short' : 'Over'} by {kes(Math.abs(v))}</span>;
}

// ── Open ───────────────────────────────────────────────────────────
function OpenForm({ storeId, state }: { storeId: string; state: FloatState }) {
  const open = useOpenFloat();
  const last = state.lastClosed;
  const [cash, setCash] = useState(last ? String(Number(last.closingCash)) : '');
  const [flt, setFlt] = useState(last ? String(Number(last.closingFloat)) : '');
  const [error, setError] = useState('');
  const changed = last && (Number(cash) !== Number(last.closingCash) || Number(flt) !== Number(last.closingFloat));

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError('');
    try { await open.mutateAsync({ storeId, openingCash: Number(cash), openingFloat: Number(flt) }); }
    catch (err) { setError((err as Error).message); }
  }
  return (
    <form onSubmit={submit} className="max-w-md bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
      <div className="flex items-center gap-2 text-gray-900 font-semibold"><Unlock className="w-5 h-5" /> Open today's float</div>
      <p className="text-sm text-gray-500">Count the drawer and read the M-Pesa float balance from the agent app. One float is shared by everyone working this store.</p>
      <label className="block text-sm font-medium text-gray-700">Cash in drawer
        <input className={`${input} mt-1`} inputMode="decimal" value={cash} onChange={e => setCash(e.target.value)} placeholder="0" autoFocus />
      </label>
      <label className="block text-sm font-medium text-gray-700">M-Pesa float balance
        <input className={`${input} mt-1`} inputMode="decimal" value={flt} onChange={e => setFlt(e.target.value)} placeholder="0" />
      </label>
      <p className="text-sm text-gray-700">Total (cash + float): <b>{kes((Number(cash) || 0) + (Number(flt) || 0))}</b></p>
      {last && (
        <p className={`text-xs ${changed ? 'text-amber-600' : 'text-gray-400'}`}>
          Last closed {dateTime(last.closedAt)} at {kes(last.closingCash)} cash / {kes(last.closingFloat)} float
          {changed ? '. These differ from that, so something moved since closing.' : '.'}
        </p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button disabled={open.isPending || cash === '' || flt === ''} className="w-full py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-2">
        {open.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Open float
      </button>
    </form>
  );
}

// ── Record ─────────────────────────────────────────────────────────
function RecordForm({ storeId }: { storeId: string }) {
  const rec = useRecordTxn();
  const [type, setType] = useState<AgentTxnType>('DEPOSIT');
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [warn, setWarn] = useState<string | null>(null);

  async function send(force = false) {
    setError(''); setWarn(null);
    try {
      await rec.mutateAsync({ storeId, type, amount: Number(amount), reference: reference || undefined, customerPhone: phone || undefined, notes: notes || undefined, force });
      setAmount(''); setReference(''); setPhone(''); setNotes('');
    } catch (err) {
      const e = err as ApiError;
      if (e.code === 'INSUFFICIENT_FLOAT' || e.code === 'INSUFFICIENT_CASH') setWarn(e.message);
      else setError(e.message);
    }
  }
  const eff = TXN_EFFECT[type];
  return (
    <form onSubmit={e => { e.preventDefault(); send(); }} className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
      <h2 className="font-semibold text-gray-900">Record transaction</h2>
      <div className="space-y-2">
        {TXN_GROUPS.map(g => (
          <div key={g.label} className="flex flex-wrap items-center gap-2">
            <span className="w-14 text-xs text-gray-400">{g.label}</span>
            {g.types.map(t => (
              <button type="button" key={t} onClick={() => setType(t)}
                className={`px-3 py-1.5 rounded-full text-sm border ${type === t ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}>
                {TXN_LABELS[t]}
              </button>
            ))}
          </div>
        ))}
      </div>
      <p className="text-xs text-gray-500">
        {TXN_HINTS[type]} · cash {eff.cash > 0 ? '▲' : eff.cash < 0 ? '▼' : '–'} · float {eff.float > 0 ? '▲' : eff.float < 0 ? '▼' : '–'}
        {BANK_TYPES.includes(type) && ' · bank movement'}
      </p>
      <div className="grid sm:grid-cols-2 gap-3">
        <input className={input} inputMode="decimal" placeholder="Amount (KES)" value={amount} onChange={e => setAmount(e.target.value)} />
        {NEEDS_REFERENCE.includes(type) && (
          <input className={input} placeholder={type.includes('BANK') ? 'Bank slip / reference' : 'M-Pesa code (e.g. SKL4X7Y2AB)'} value={reference} onChange={e => setReference(e.target.value)} />
        )}
        {NEEDS_PHONE.includes(type) && <input className={input} inputMode="tel" placeholder="Customer phone (optional)" value={phone} onChange={e => setPhone(e.target.value)} />}
        <input className={input} placeholder={type.startsWith('OTHER') ? 'What was it for? (required)' : 'Notes (optional)'} value={notes} onChange={e => setNotes(e.target.value)} />
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {warn && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
          {warn} Record it anyway?
          <button type="button" onClick={() => send(true)} className="ml-2 font-semibold underline">Yes, record</button>
        </div>
      )}
      <button disabled={rec.isPending || !amount} className="px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold disabled:opacity-50 flex items-center gap-2">
        {rec.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Record
      </button>
    </form>
  );
}

// ── Transactions ───────────────────────────────────────────────────
function TxnList({ s, canManage }: { s: FloatSummary; canManage: boolean }) {
  const voidTxn = useVoidTxn();
  const [error, setError] = useState('');
  const isOpen = s.session.status === 'OPEN';

  async function doVoid(id: string) {
    const reason = window.prompt('Reason for voiding this transaction?');
    if (!reason) return;
    setError('');
    try { await voidTxn.mutateAsync({ id, reason }); } catch (e) { setError((e as Error).message); }
  }
  if (s.session.transactions.length === 0) return <p className="text-sm text-gray-500">No transactions yet.</p>;
  return (
    <div className="space-y-2">
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-gray-500 border-b">
            <tr><th className="py-2 pr-3">Time</th><th className="pr-3">Type</th><th className="pr-3 text-right">Amount</th><th className="pr-3">Reference</th><th className="pr-3">By</th><th /></tr>
          </thead>
          <tbody>
            {s.session.transactions.map(t => (
              <tr key={t.id} className={`border-b border-gray-100 ${t.voidedAt ? 'text-gray-400 line-through' : ''}`}>
                <td className="py-2 pr-3 whitespace-nowrap">{time(t.createdAt)}</td>
                <td className="pr-3">{TXN_LABELS[t.type]}{t.notes && <span className="block text-xs text-gray-400 no-underline">{t.notes}</span>}</td>
                <td className="pr-3 text-right font-medium">{kes(t.amount)}</td>
                <td className="pr-3 font-mono text-xs">{t.reference ?? '—'}</td>
                <td className="pr-3">{t.user.name}</td>
                <td className="text-right">
                  {isOpen && canManage && !t.voidedAt && (
                    <button onClick={() => doVoid(t.id)} title="Void" className="text-gray-400 hover:text-red-600"><Ban className="w-4 h-4" /></button>
                  )}
                  {t.voidedAt && <span className="text-xs">voided</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Close ──────────────────────────────────────────────────────────
function CloseForm({ s }: { s: FloatSummary }) {
  const close = useCloseFloat();
  const [cash, setCash] = useState('');
  const [flt, setFlt] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const ready = cash !== '' && flt !== '';
  const cv = ready ? variance(Number(cash), s.expectedCash) : 0;
  const fv = ready ? variance(Number(flt), s.expectedFloat) : 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError('');
    if (!window.confirm('Close the float? Transactions can no longer be changed afterwards.')) return;
    try { await close.mutateAsync({ id: s.session.id, closingCash: Number(cash), closingFloat: Number(flt), notes }); }
    catch (err) { setError((err as Error).message); }
  }
  return (
    <form onSubmit={submit} className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
      <div className="flex items-center gap-2 font-semibold text-gray-900"><Lock className="w-5 h-5" /> Close float</div>
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700">Counted cash
            <input className={`${input} mt-1`} inputMode="decimal" value={cash} onChange={e => setCash(e.target.value)} />
          </label>
          <p className="text-xs text-gray-400 mt-1">Expected {kes(s.expectedCash)}</p>
          {ready && <VarianceBadge v={cv} />}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">M-Pesa float (from agent app)
            <input className={`${input} mt-1`} inputMode="decimal" value={flt} onChange={e => setFlt(e.target.value)} />
          </label>
          <p className="text-xs text-gray-400 mt-1">Expected {kes(s.expectedFloat)}</p>
          {ready && <VarianceBadge v={fv} />}
        </div>
      </div>
      <p className="text-sm text-gray-700">
        Expected total (cash + float): <b>{kes(round2(s.expectedCash + s.expectedFloat))}</b>
        {ready && <> · Counted total: <b>{kes(round2(Number(cash) + Number(flt)))}</b></>}
      </p>
      <textarea className={input} rows={2} placeholder={ready && (cv !== 0 || fv !== 0) ? 'Explain the difference (required)' : 'Notes (optional)'} value={notes} onChange={e => setNotes(e.target.value)} />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button disabled={!ready || close.isPending} className="px-5 py-2.5 rounded-lg bg-gray-900 text-white text-sm font-semibold disabled:opacity-50 flex items-center gap-2">
        {close.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Close float
      </button>
    </form>
  );
}

// ── History ────────────────────────────────────────────────────────
/** cash + float, or null while the session has not been closed. */
const sum = (a: string | null, b: string | null) => (a == null || b == null ? null : round2(Number(a) + Number(b)));
const orDash = (n: number | null) => (n == null ? '—' : kes(n));

function History({ storeId }: { storeId: string }) {
  const [page, setPage] = useState(1);
  const { data, isLoading, error } = useFloatHistory(storeId, page);
  const rows = data?.sessions ?? [];
  const num = 'pr-3 text-right whitespace-nowrap';
  const tot = `${num} font-semibold bg-gray-50 pl-3`;
  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-5">
      <h2 className="font-semibold text-gray-900 mb-3">History</h2>
      {isLoading ? <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
        : error ? <p className="text-sm text-red-600">{(error as Error).message}</p>
        : rows.length === 0 ? <p className="text-sm text-gray-500">No sessions yet.</p> : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-gray-500 border-b">
                <tr>
                  <th className="py-2 pr-3">Opened</th><th className="pr-3">Closed by</th>
                  <th className={num}>Open cash</th><th className={num}>Open float</th><th className={tot}>Open total</th>
                  <th className={`${num} pl-3`}>Close cash</th><th className={num}>Close float</th><th className={tot}>Close total</th>
                  <th className={`${num} pl-3`}>Cash var.</th><th className={num}>Float var.</th><th className={tot}>Total var.</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => {
                  const open = r.status === 'OPEN';
                  const cv = Number(r.cashVariance ?? 0), fv = Number(r.floatVariance ?? 0), tv = round2(cv + fv);
                  const red = (v: number) => (v ? 'text-red-600 font-medium' : '');
                  return (
                    <tr key={r.id} className="border-b border-gray-100">
                      <td className="py-2 pr-3 whitespace-nowrap">{dateTime(r.openedAt)}</td>
                      <td className="pr-3">{open ? <span className="text-blue-600">Open</span> : r.closedBy?.name}</td>
                      <td className={num}>{kes(r.openingCash)}</td>
                      <td className={num}>{kes(r.openingFloat)}</td>
                      <td className={tot}>{orDash(sum(r.openingCash, r.openingFloat))}</td>
                      <td className={`${num} pl-3`}>{r.closingCash == null ? '—' : kes(r.closingCash)}</td>
                      <td className={num}>{r.closingFloat == null ? '—' : kes(r.closingFloat)}</td>
                      <td className={tot}>{orDash(sum(r.closingCash, r.closingFloat))}</td>
                      <td className={`${num} pl-3 ${red(cv)}`}>{open ? '—' : kes(cv)}</td>
                      <td className={`${num} ${red(fv)}`}>{open ? '—' : kes(fv)}</td>
                      <td className={`${tot} ${red(tv)}`}>{open ? '—' : kes(tv)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {data && <Pager {...data} onPage={setPage} />}
        </>
      )}
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────
export function FloatPage() {
  const { storeId } = useResolvedStore();
  const { data, isLoading, error } = useFloat(storeId);
  const s = data?.current ?? null;

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><Smartphone className="w-6 h-6" /> M-Pesa Float</h1>
          <p className="text-sm text-gray-500">One float per store, shared by all attendants.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Link href="/float/transactions" className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-gray-300 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50">
            <List className="w-4 h-4" /> All transactions
          </Link>
          <StoreSwitcher />
        </div>
      </div>

      {isLoading || !storeId ? <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
        : error ? <p className="text-red-600 text-sm">{(error as Error).message}</p>
        : !data ? null
        : !s ? (
          data.can.record ? <OpenForm key={storeId} storeId={storeId} state={data} /> : <p className="text-sm text-gray-500">The float is not open. Ask an attendant to open it.</p>
        ) : (
          <>
            <p className="text-sm text-gray-500">Open since {dateTime(s.session.openedAt)} · opened by {s.session.openedBy.name}</p>
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-5">
              <p className="text-xs font-medium uppercase tracking-wide text-blue-700">Daily total (cash + float, expected)</p>
              <p className="mt-1 text-3xl font-bold text-gray-900">{kes(round2(s.expectedCash + s.expectedFloat))}</p>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Money label="Cash in drawer (expected)" value={s.expectedCash} />
              <Money label="M-Pesa float (expected)" value={s.expectedFloat} />
              <Money label="Deposits" value={s.totals.deposits} />
              <Money label="Withdrawals" value={s.totals.withdrawals} />
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              <Money label="Opening cash" value={s.session.openingCash} />
              <Money label="Opening float" value={s.session.openingFloat} />
              <Money label="Cash sales (POS)" value={s.cashSales} />
              <Money label="Cash expenses paid" value={s.cashExpenses} />
              <Money label="Commission" value={s.totals.commission} />
              <div className="rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-600 space-y-0.5 col-span-2 lg:col-span-1">
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500 flex items-center gap-1"><Landmark className="w-3.5 h-3.5" /> Bank today</p>
                <p>Cash banked: <b>{kes(s.totals.bankedCash)}</b></p>
                <p>Bank → float: <b>{kes(s.totals.bankToFloat)}</b></p>
                <p>Float → bank: <b>{kes(s.totals.floatToBank)}</b></p>
                <p>Cash from bank: <b>{kes(s.totals.bankCashDrawn)}</b></p>
                <p className="pt-1 text-xs text-gray-500">M-Pesa STK Push taken at this till: <b>{kes(s.stkCollected)}</b> (goes to the till/paybill, not the drawer or float)</p>
                {s.stkUnclaimed > 0 && (
                  <p className="text-xs text-amber-700">{s.stkUnclaimedCount} paid STK prompt(s) worth <b>{kes(s.stkUnclaimed)}</b> were never recorded as a sale.</p>
                )}
              </div>
            </div>
            {data.can.record && <RecordForm storeId={storeId} />}
            <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
              <h2 className="font-semibold text-gray-900 flex items-center gap-2"><Banknote className="w-5 h-5" /> Transactions ({s.totals.count})</h2>
              {s.attendants.length > 0 && (
                <p className="text-xs text-gray-500">{s.attendants.map(a => `${a.name}: ${a.count} txns, ${kes(a.deposits)} in / ${kes(a.withdrawals)} out`).join('  ·  ')}</p>
              )}
              <TxnList s={s} canManage={data.can.manage} />
            </div>
            {data.can.record && <CloseForm s={s} />}
          </>
        )}

      {data?.can.view && storeId && <History key={storeId} storeId={storeId} />}
    </div>
  );
}
