'use client';

// Sends an M-Pesa STK Push and waits for the customer's PIN. Used by the POS, credit repayments, the storefront
// checkout and plan payments: each passes its own start() / poll() so the same screen works for all of them.
import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, Smartphone, XCircle } from 'lucide-react';
import { normalizeMsisdn } from '@/lib/mpesa-core';

export interface StkView {
  id: string;
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'TIMEOUT';
  amount: number;
  receipt: string | null;
  claimed: boolean;
  message: string;
}

const POLL_MS = 3000;
const GIVE_UP_MS = 4 * 60_000;

export function StkPrompt({
  amount, defaultPhone = '', start, poll, onPaid, onChange, disabled, buttonLabel = 'Send M-Pesa prompt',
}: {
  amount: number;                                   // shown on the button; the server decides the final whole-shilling amount
  defaultPhone?: string;
  start: (phone: string) => Promise<StkView>;
  poll: (id: string) => Promise<StkView>;
  onPaid: (v: StkView) => void;
  onChange?: (v: StkView | null) => void;           // every state change, so the parent can lock its form while a prompt is live
  disabled?: boolean;
  buttonLabel?: string;
}) {
  const [phone, setPhone] = useState(defaultPhone);
  const [view, setView] = useState<StkView | null>(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [stalled, setStalled] = useState(false);    // stopped polling while the prompt is still PENDING
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);
  const paidFired = useRef(false);

  useEffect(() => { setPhone(p => p || defaultPhone); }, [defaultPhone]);
  useEffect(() => {
    alive.current = true;   // effects can be torn down and run again (e.g. React Strict Mode in development)
    return () => { alive.current = false; if (timer.current) clearTimeout(timer.current); };
  }, []);

  const update = useCallback((v: StkView | null) => { setView(v); onChange?.(v); }, [onChange]);

  const loop = useCallback((id: string, startedAt: number) => {
    timer.current = setTimeout(async () => {
      if (!alive.current) return;
      try {
        const v = await poll(id);
        if (!alive.current) return;
        setError('');
        update(v);
        if (v.status === 'SUCCESS') {
          if (!paidFired.current) { paidFired.current = true; onPaid(v); }
          return;
        }
        if (v.status !== 'PENDING') return;
      } catch (e: any) {
        // a dropped poll is not a failed payment: keep trying, but say why the screen is not updating
        if (!alive.current) return;
        setError(e?.message || 'Could not check the payment.');
      }
      if (Date.now() - startedAt > GIVE_UP_MS) {
        setStalled(true);
        setError('No confirmation yet. If the customer has paid, check the M-Pesa SMS, then use the manual option.');
        return;
      }
      loop(id, startedAt);
    }, POLL_MS);
  }, [poll, update, onPaid]);

  async function send() {
    setError('');
    setStalled(false);
    if (!normalizeMsisdn(phone)) return setError('Enter a valid Safaricom number, e.g. 0712 345 678');
    setSending(true);
    paidFired.current = false;
    try {
      const v = await start(phone.trim());
      update(v);
      if (v.status === 'SUCCESS') { paidFired.current = true; onPaid(v); }
      else if (v.status === 'PENDING') loop(v.id, Date.now());
    } catch (e: any) {
      setError(e?.message || 'Could not send the prompt.');
    } finally {
      setSending(false);
    }
  }

  function checkAgain() {
    if (!view) return;
    setStalled(false);
    setError('');
    loop(view.id, Date.now());
  }

  const pending = view?.status === 'PENDING';
  const done = view?.status === 'SUCCESS';
  const failed = view && !pending && !done;

  return (
    <div className="rounded-lg border border-green-200 bg-green-50 p-4 space-y-3 text-gray-700">
      <div className="flex items-center gap-2 text-sm font-semibold text-green-800">
        <Smartphone className="w-4 h-4" /> M-Pesa prompt (STK Push)
      </div>

      {done ? (
        <div className="flex items-start gap-2 text-sm text-green-800">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">KES {view!.amount.toLocaleString()} received</div>
            {view!.receipt && <div className="font-mono text-xs mt-0.5">Receipt {view!.receipt}</div>}
          </div>
        </div>
      ) : (
        <>
          <input
            type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="Customer's M-Pesa number, 07XX XXX XXX"
            disabled={disabled || pending || sending}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-green-500 disabled:bg-gray-50"
          />
          {pending && !stalled && (
            <div className="flex items-center gap-2 text-sm text-green-800">
              <Loader2 className="w-4 h-4 animate-spin" /> {view!.message}
            </div>
          )}
          {failed && (
            <div className="flex items-start gap-2 text-sm text-red-700">
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" /> {view!.message}
            </div>
          )}
          {error && <p className="text-xs text-red-600">{error}</p>}
          {pending && stalled && (
            <button type="button" onClick={checkAgain} className="w-full py-2 border border-green-600 text-green-700 rounded-lg text-sm font-semibold">
              Check payment again
            </button>
          )}
          <button
            type="button" onClick={send} disabled={disabled || pending || sending || !(amount > 0)}
            className="w-full py-2.5 bg-green-600 text-white rounded-lg text-sm font-semibold hover:bg-green-700 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {sending && <Loader2 className="w-4 h-4 animate-spin" />}
            {failed ? 'Send again' : buttonLabel}
            {amount > 0 && ` · KES ${Math.ceil(amount - 1e-9).toLocaleString()}`}
          </button>
        </>
      )}
    </div>
  );
}

// ── fetch helpers shared by the callers ────────────────────────────────
export async function asJson<T>(pending: Promise<Response>, fallback: string): Promise<T> {
  const res = await pending;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? fallback);
  return body as T;
}

export const postJson = (url: string, body: unknown) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** POS checkout and credit repayments (cashier side). */
export const startPosStk = (b: { purpose: 'SALE' | 'REPAYMENT'; amount: number; phone: string; storeId?: string; saleId?: string }) =>
  asJson<StkView>(postJson('/api/mpesa/stk', b), 'Could not send the prompt');

/** Status of any prompt that belongs to the signed-in business (POS, repayment, plan payment). */
export const pollStk = (id: string) => asJson<StkView>(fetch(`/api/mpesa/stk/${id}`), 'Could not check the payment');
