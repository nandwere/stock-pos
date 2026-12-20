// src/lib/mpesa-core.ts — M-Pesa STK Push rules that need no database and no network.
// Safe on the client and the server. (stkPassword uses Buffer, so call it server-side only.)

export type StkOutcome = 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'TIMEOUT';

/** Daraja result codes we treat specially. 0 = paid. Everything else not listed here is a plain failure. */
export const RESULT_CANCELLED = 1032; // customer dismissed the prompt
export const RESULT_TIMEOUT = 1037;   // prompt expired / phone unreachable

export const outcomeFor = (resultCode: number): StkOutcome =>
  resultCode === 0 ? 'SUCCESS' : resultCode === RESULT_CANCELLED ? 'CANCELLED' : resultCode === RESULT_TIMEOUT ? 'TIMEOUT' : 'FAILED';

/** A customer-friendly line for the result codes cashiers see most. */
export function friendlyResult(resultCode: number | null | undefined, fallback?: string | null): string {
  switch (resultCode) {
    case 0: return 'Payment received.';
    case 1: return 'The customer has insufficient M-Pesa balance.';
    case 1001: return 'The customer is already completing another M-Pesa transaction. Try again in a minute.';
    case 1019: return 'The prompt expired before it was answered.';
    case 1025: case 1032: return 'The customer cancelled the prompt.';
    case 1037: return 'No answer from the customer\'s phone. Ask them to check it is on, then retry.';
    case 2001: return 'The customer entered the wrong M-Pesa PIN.';
    case 17: return 'M-Pesa blocked the payment (limit reached). Try a smaller amount or another method.';
    default: return fallback || 'The payment did not go through.';
  }
}

/**
 * Normalises a Kenyan mobile number to the 2547XXXXXXXX / 2541XXXXXXXX form Daraja wants.
 * Accepts 07xx…, 01xx…, 7xx…, 254…, +254… with spaces or dashes. Returns null if it cannot be one.
 */
export function normalizeMsisdn(input: string | null | undefined): string | null {
  if (!input) return null;
  let d = String(input).replace(/[\s\-().]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  if (/^0[17]\d{8}$/.test(d)) d = '254' + d.slice(1);
  else if (/^[17]\d{8}$/.test(d)) d = '254' + d;
  return /^254[17]\d{8}$/.test(d) ? d : null;
}

/** 2547XXXXXXXX → 2547XX***XXX, for logs and screens that should not show the full number. */
export const maskMsisdn = (m: string) => (m.length >= 9 ? `${m.slice(0, 5)}***${m.slice(-3)}` : m);

/**
 * STK Push only takes whole shillings. A total of 150.50 is prompted as 151; the sale still records 150.50.
 * The small epsilon stops 150.00000000000003 (float noise) from becoming 151.
 */
export const stkAmountFor = (due: number) => Math.max(1, Math.ceil(due - 1e-9));

/** Daraja timestamp, YYYYMMDDHHmmss, in East Africa time (UTC+3). */
export function stkTimestamp(now: Date = new Date()): string {
  const t = new Date(now.getTime() + 3 * 3_600_000);
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${t.getUTCFullYear()}${p(t.getUTCMonth() + 1)}${p(t.getUTCDate())}${p(t.getUTCHours())}${p(t.getUTCMinutes())}${p(t.getUTCSeconds())}`;
}

export const stkPassword = (shortcode: string, passkey: string, timestamp: string) =>
  Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');

export interface ParsedCallback {
  merchantRequestId: string;
  checkoutRequestId: string;
  resultCode: number;
  resultDesc: string;
  amount: number | null;
  receipt: string | null;
  phone: string | null;
  transactionDate: string | null;
}

/** Reads Safaricom's callback body. Returns null when it is not a recognisable STK callback. */
export function parseStkCallback(body: any): ParsedCallback | null {
  const cb = body?.Body?.stkCallback;
  if (!cb || typeof cb.CheckoutRequestID !== 'string' || cb.ResultCode == null) return null;
  const items: { Name: string; Value?: string | number }[] = cb.CallbackMetadata?.Item ?? [];
  const pick = (name: string) => items.find(i => i?.Name === name)?.Value;
  const amount = pick('Amount');
  const receipt = pick('MpesaReceiptNumber');
  const phone = pick('PhoneNumber');
  const date = pick('TransactionDate');
  return {
    merchantRequestId: String(cb.MerchantRequestID ?? ''),
    checkoutRequestId: cb.CheckoutRequestID,
    resultCode: Number(cb.ResultCode),
    resultDesc: String(cb.ResultDesc ?? ''),
    amount: amount == null ? null : Number(amount),
    receipt: receipt == null ? null : String(receipt).toUpperCase(),
    phone: phone == null ? null : String(phone),
    transactionDate: date == null ? null : String(date),
  };
}

/** What a sale / repayment must check before it spends an STK payment. Returns an error message, or null when fine. */
export function claimProblem(
  stk: { status: string; claimedAt: Date | null; purpose: string; amount: number; mpesaReceipt: string | null; storeId?: string | null },
  want: { purposes: string[]; payAmount: number; storeId?: string | null },
): string | null {
  if (!want.purposes.includes(stk.purpose)) return 'That M-Pesa payment was started for something else.';
  if (stk.status !== 'SUCCESS') return 'That M-Pesa payment has not been confirmed yet.';
  if (stk.claimedAt) return 'That M-Pesa payment has already been used.';
  if (want.storeId && stk.storeId && stk.storeId !== want.storeId) return 'That M-Pesa payment was taken at a different store.';
  // The prompt is whole shillings, so it may exceed the recorded amount by less than KES 1 (rounded up), never fall short.
  if (stk.amount + 1e-9 < want.payAmount) return `The customer paid KES ${stk.amount}, which is less than the KES ${want.payAmount} due.`;
  if (stk.amount - want.payAmount >= 1) return `The customer paid KES ${stk.amount} but the amount due is KES ${want.payAmount}. Refund the difference or start a new prompt.`;
  return null;
}
