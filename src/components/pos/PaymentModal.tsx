// components/pos/PaymentModal.tsx — replaces the inline PaymentModal in POSInterfaceWithState.tsx
'use client';

import { useEffect, useState } from 'react';
import { Banknote, CreditCard, Smartphone, Receipt, X, Gift } from 'lucide-react';
import { formatCurrency } from '@/lib/stock-calculations';
import { useLoyaltyLookup } from '@/lib/hooks/use-loyalty-lookup';
import { StkPrompt, startPosStk, pollStk, type StkView } from '@/components/payments/StkPrompt';
import { useStkAvailability } from '@/lib/hooks/use-stk';

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export function PaymentModal({ total, storeId, onClose, onComplete }: any) {
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'CREDIT' | 'MOBILE_MONEY'>('CASH');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [redeem, setRedeem] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const isCredit = paymentMethod === 'CREDIT';
  const [stkPaid, setStkPaid] = useState<StkView | null>(null);   // a confirmed STK Push for this sale
  const { data: stkAvail } = useStkAvailability();
  const showStk = paymentMethod === 'MOBILE_MONEY' && !!stkAvail?.available;

  const phoneValid = /^\+?\d{7,15}$/.test(customerPhone.trim());

  // ── Loyalty ───────────────────────────────────────────────────────────────
  const { data: lookup } = useLoyaltyLookup(phoneValid ? customerPhone.trim() : '');
  const program = lookup?.program ?? null;
  const customer = phoneValid ? lookup?.customer ?? null : null;
  const balance = customer?.loyaltyPoints ?? 0;

  const maxPts = program
    ? Math.min(balance, Math.floor((total * program.maxRedeemPercent) / 100 / program.pointValue))
    : 0;
  const canRedeem = !!program && !!customer && maxPts > 0 && maxPts >= program.minRedeemPoints;
  const redeemPts = Math.max(0, Math.floor(Number(redeem) || 0));
  const redeemValid = redeemPts === 0 || (canRedeem && redeemPts <= maxPts && redeemPts >= program!.minRedeemPoints);
  const discount = program && redeemPts > 0 && redeemValid ? round3(redeemPts * program.pointValue) : 0;
  const due = Math.max(0, round3(total - discount));

  const [amountPaid, setAmountPaid] = useState('0');
  useEffect(() => { setRedeem(''); }, [customerPhone]);
  // useEffect(() => { setAmountPaid(String(due)); }, [due]);   // keep "amount paid" in step with the discounted total

  const earnPreview = program && phoneValid ? Math.floor(due / program.spendPerPoint) : 0;

  // ── Validation ────────────────────────────────────────────────────────────
  const creditFieldsValid = !isCredit || (customerName.trim().length > 0 && phoneValid && dueDate.length > 0);
  // The prompt is whole shillings, so it may be up to KES 1 above the total (rounded up) but never below it.
  // If the total changes after the customer has paid (e.g. points redeemed afterwards), the sale cannot be recorded against it.
  const stkMatches = !!stkPaid && stkPaid.amount >= due - 1e-9 && stkPaid.amount - due < 1;
  const stkMismatch = !!stkPaid && !stkMatches;
  const amountValid = stkMatches || (isCredit ? parseFloat(amountPaid || '0') >= 0 : parseFloat(amountPaid || '0') >= due);
  const change = stkMatches ? 0 : Math.max(0, parseFloat(amountPaid || '0') - due);
  const canComplete = amountValid && !stkMismatch && creditFieldsValid && redeemValid && !submitting;

  const handleComplete = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onComplete({
        paymentMethod,
        amountPaid: stkMatches ? due : parseFloat(amountPaid),
        change,
        ...(stkMatches && showStk && { stkPaymentId: stkPaid!.id }),
        customerName: customerName || undefined,
        ...(phoneValid && { customerPhone: customerPhone.trim() }),
        ...(isCredit && { dueDate }),
        ...(redeemPts > 0 && redeemValid && { redeemPoints: redeemPts }),
      });
    } catch {
      setSubmitting(false);
    }
  };

  const field = 'w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50';

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center text-gray-500 justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md max-h-[95vh] overflow-y-auto">
        <div className="p-6 border-b flex items-center justify-between">
          <h2 className="text-xl font-bold">Payment</h2>
          <button onClick={onClose} disabled={submitting}
            className="text-gray-500 hover:text-gray-700 disabled:opacity-40 disabled:cursor-not-allowed">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="text-center py-4 bg-blue-50 rounded-lg">
            <div className="text-sm text-gray-600 mb-1">Amount Due</div>
            {discount > 0 && (
              <div className="text-sm text-gray-400 line-through">{formatCurrency(total)}</div>
            )}
            <div className="text-3xl font-bold text-blue-600">{formatCurrency(due)}</div>
            {discount > 0 && (
              <div className="text-xs text-purple-600 font-medium mt-1">
                {formatCurrency(discount)} off with {redeemPts} points
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Payment Method</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { value: 'CASH', icon: Banknote, label: 'Cash' },
                { value: 'CREDIT', icon: CreditCard, label: 'Credit' },
                { value: 'MOBILE_MONEY', icon: Smartphone, label: 'M-Pesa' },
              ].map(({ value, icon: Icon, label }) => (
                <button key={value} onClick={() => !submitting && !stkPaid && setPaymentMethod(value as any)} disabled={submitting || !!stkPaid}
                  className={`p-3 border rounded-lg flex flex-col items-center gap-2 transition-colors disabled:opacity-50 ${paymentMethod === value ? 'border-blue-600 bg-blue-50' : 'border-gray-300 hover:border-gray-400'}`}>
                  <Icon className="w-6 h-6" />
                  <span className="text-sm font-medium">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {showStk && (
            <>
              <StkPrompt
                amount={due}
                defaultPhone={customerPhone}
                disabled={submitting || due <= 0}
                start={(phone) => startPosStk({ purpose: 'SALE', amount: due, phone, storeId })}
                poll={pollStk}
                onPaid={setStkPaid}
              />
              {stkMismatch && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
                  The customer paid KES {stkPaid!.amount.toLocaleString()}, but the amount due is now {formatCurrency(due)}.
                  Put the total back (for example, remove the points redemption) or refund the customer, then complete the sale.
                </div>
              )}
            </>
          )}

          <div className={stkMatches ? 'hidden' : undefined}>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Amount Tendered {isCredit && <span className="text-gray-400 font-normal">(deposit, optional)</span>}
            </label>
            <input type="number" value={amountPaid}
              onFocus={e => e.target.select()}
              onChange={e => setAmountPaid(e.target.value)} disabled={submitting}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg text-lg font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
              step="0.01" min={0} max={isCredit ? due : undefined} />
          </div>
          <button type="button" onClick={() => setAmountPaid(String(due))} disabled={submitting}
            className={`mt-2 text-sm text-blue-600 hover:underline ${stkMatches ? 'hidden' : ''}`}>
            Exact amount
          </button>

          {change > 0 && !isCredit && (
            <div className="bg-green-50 p-4 rounded-lg">
              <div className="text-sm text-gray-600 mb-1">Change</div>
              <div className="text-2xl font-bold text-green-600">{formatCurrency(change)}</div>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Customer Phone <span className="text-gray-400 font-normal">{isCredit ? '*' : '(optional, for loyalty points)'}</span>
            </label>
            <input type="tel" value={customerPhone} onChange={e => setCustomerPhone(e.target.value)} disabled={submitting}
              className={`${field} ${customerPhone && !phoneValid ? 'border-red-400' : ''}`} placeholder="+254 7XX XXX XXX" />
            {customerPhone && !phoneValid && <p className="text-xs text-red-500 mt-1">Enter a valid phone number</p>}
          </div>

          {isCredit ? (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 space-y-4">
              <div className="text-sm font-semibold text-amber-800">Credit sale — customer details required</div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Customer Name <span className="text-red-500">*</span></label>
                <input type="text" value={customerName} onChange={e => setCustomerName(e.target.value)} disabled={submitting}
                  className={field} placeholder="Full name" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Repayment Due Date <span className="text-red-500">*</span></label>
                <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} disabled={submitting}
                  min={new Date().toISOString().split('T')[0]} className={field} />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Customer Name (Optional)</label>
                <input type="text" value={customerName} onChange={e => setCustomerName(e.target.value)} disabled={submitting}
                  className={field} placeholder="Enter customer name" />
              </div>
            </div>
          )}

          {/* Loyalty block — only when the program is on and a valid phone has been entered */}
          {program && phoneValid && (
            <div className="bg-purple-50 border border-purple-200 rounded-lg p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-purple-800">
                <Gift className="w-4 h-4" />
                {customer ? `${customer.name} · ${balance.toLocaleString()} points` : 'New loyalty customer'}
              </div>

              {customer && balance > 0 && (
                canRedeem ? (
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">
                      Redeem points <span className="text-gray-400 font-normal">(max {maxPts.toLocaleString()})</span>
                    </label>
                    <div className="flex gap-2">
                      <input type="number" min={0} max={maxPts} value={redeem} onChange={e => setRedeem(e.target.value)}
                        disabled={submitting || !!stkPaid} placeholder="0"
                        className={`${field} ${redeem && !redeemValid ? 'border-red-400' : ''}`} />
                      <button type="button" onClick={() => setRedeem(String(maxPts))} disabled={submitting}
                        className="px-3 border border-purple-300 text-purple-700 rounded-lg text-sm font-medium hover:bg-purple-100 whitespace-nowrap">
                        Use max
                      </button>
                    </div>
                    {redeem && !redeemValid && (
                      <p className="text-xs text-red-500">
                        Enter {program.minRedeemPoints}–{maxPts} points.
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-gray-500">
                    Needs at least {program.minRedeemPoints} points to redeem on this sale.
                  </p>
                )
              )}

              {earnPreview > 0 && (
                <p className="text-xs text-purple-700">
                  This sale earns <strong>{earnPreview} points</strong>{isCredit ? ' once fully paid' : ''}.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="p-6 border-t flex gap-3">
          <button onClick={onClose} disabled={submitting}
            className="flex-1 px-4 py-3 border border-gray-300 rounded-lg font-semibold hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed">
            Cancel
          </button>
          <button onClick={handleComplete} disabled={!canComplete}
            className="flex-1 px-4 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center gap-2">
            {submitting ? (
              <>
                <svg className="animate-spin w-5 h-5" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                Processing…
              </>
            ) : (<><Receipt className="w-5 h-5" />Complete Sale</>)}
          </button>
        </div>
      </div>
    </div>
  );
}