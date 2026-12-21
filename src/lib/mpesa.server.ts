// src/lib/mpesa.server.ts — Daraja STK Push: send the prompt, record it, and settle it when Safaricom answers.
//
// Whose money?
//   INVOICE  → the PLATFORM's shortcode, from env: MPESA_ENV, MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET,
//              MPESA_SHORTCODE, MPESA_PASSKEY, (MPESA_TRANSACTION_TYPE, MPESA_PARTY_B)
//   others   → the MERCHANT's own credentials (MerchantMpesa table), so customer payments land in their till/paybill.
// Callback:  APP_BASE_URL + /api/mpesa/callback/<MPESA_CALLBACK_SECRET>   (Safaricom must be able to reach it over https)
// At rest:   merchant secrets are encrypted with MPESA_SECRET_KEY.
import type { Prisma, StkPurpose } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { settleInvoice, afterBillingChange } from '@/lib/billing.server';
import { decryptSecret } from '@/lib/mpesa-secrets.server';
import { outcomeFor, stkPassword, stkTimestamp, friendlyResult, type ParsedCallback, type StkOutcome } from '@/lib/mpesa-core';

export class StkError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export interface DarajaCreds {
  environment: 'sandbox' | 'production';
  consumerKey: string;
  consumerSecret: string;
  shortcode: string;     // BusinessShortCode (paybill, or the till's head-office number)
  passkey: string;
  transactionType: 'CustomerPayBillOnline' | 'CustomerBuyGoodsOnline';
  partyB: string;        // who receives the money (paybill: = shortcode; till: the till number)
}

const baseUrl = (env: string) => (env === 'production' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke');

export function platformCreds(): DarajaCreds {
  const e = process.env;
  if (!e.MPESA_CONSUMER_KEY || !e.MPESA_CONSUMER_SECRET || !e.MPESA_SHORTCODE || !e.MPESA_PASSKEY) {
    throw new StkError(503, 'M-Pesa STK Push is not set up on this server yet. Pay with the manual option instead.');
  }
  return {
    environment: e.MPESA_ENV === 'production' ? 'production' : 'sandbox',
    consumerKey: e.MPESA_CONSUMER_KEY, consumerSecret: e.MPESA_CONSUMER_SECRET,
    shortcode: e.MPESA_SHORTCODE, passkey: e.MPESA_PASSKEY,
    transactionType: e.MPESA_TRANSACTION_TYPE === 'CustomerBuyGoodsOnline' ? 'CustomerBuyGoodsOnline' : 'CustomerPayBillOnline',
    partyB: e.MPESA_PARTY_B || e.MPESA_SHORTCODE,
  };
}

export async function merchantCreds(merchantId: string): Promise<DarajaCreds> {
  const row = await prisma.merchantMpesa.findUnique({ where: { merchantId } });
  if (!row || !row.enabled) throw new StkError(409, 'STK Push is not set up for this business. An admin can add the M-Pesa details in Settings.');
  const secret = process.env.MPESA_SECRET_KEY ?? '';
  try {
    return {
      environment: row.environment === 'production' ? 'production' : 'sandbox',
      consumerKey: decryptSecret(row.consumerKey, secret),
      consumerSecret: decryptSecret(row.consumerSecret, secret),
      passkey: decryptSecret(row.passkey, secret),
      shortcode: row.shortcode,
      transactionType: row.transactionType === 'CustomerBuyGoodsOnline' ? 'CustomerBuyGoodsOnline' : 'CustomerPayBillOnline',
      partyB: row.partyB || row.shortcode,
    };
  } catch {
    throw new StkError(500, 'The saved M-Pesa credentials cannot be read. Re-enter them in Settings.');
  }
}

export const credsFor = (purpose: StkPurpose, merchantId: string) => (purpose === 'INVOICE' ? Promise.resolve(platformCreds()) : merchantCreds(merchantId));

/** Public URL Safaricom posts the result to. */
export function callbackUrl(): string {
  const secret = process.env.MPESA_CALLBACK_SECRET;
  const base = (process.env.APP_BASE_URL || process.env.APP_URL || '').replace(/\/$/, '');
  if (!secret || !base) throw new StkError(503, 'M-Pesa STK Push is not set up on this server yet (APP_BASE_URL / MPESA_CALLBACK_SECRET).');
  return `${base}/api/callback/${secret}`;
}

// ── OAuth token (cached until shortly before it expires) ──────────────
const tokens = new Map<string, { token: string; exp: number }>();

async function accessToken(c: DarajaCreds): Promise<string> {
  const key = `${c.environment}:${c.consumerKey}`;
  const hit = tokens.get(key);
  if (hit && hit.exp > Date.now()) return hit.token;
  const res = await fetch(`${baseUrl(c.environment)}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: 'Basic ' + Buffer.from(`${c.consumerKey}:${c.consumerSecret}`).toString('base64') },
    cache: 'no-store',
  });
  const j: any = await res.json().catch(() => null);
  if (!res.ok || !j?.access_token) {
    console.error('[mpesa] token request failed', res.status, j);
    throw new StkError(502, 'Could not reach M-Pesa (the credentials may be wrong). Check the M-Pesa settings.');
  }
  tokens.set(key, { token: j.access_token, exp: Date.now() + Math.max(60, Number(j.expires_in ?? 3599) - 60) * 1000 });
  return j.access_token;
}

async function daraja(c: DarajaCreds, path: string, body: unknown) {
  const res = await fetch(`${baseUrl(c.environment)}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accessToken(c)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  const json: any = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, json };
}

// ── Send a prompt ─────────────────────────────────────────────────────
export interface StartStk {
  merchantId: string;
  purpose: StkPurpose;
  amount: number;          // whole KES (use stkAmountFor)
  phone: string;           // 2547XXXXXXXX (use normalizeMsisdn)
  accountRef: string;      // shows on the customer's phone / statement (max 12 chars)
  description: string;     // max 13 chars
  storeId?: string | null;
  userId?: string | null;
  invoiceId?: string | null;
  orderId?: string | null;
}

export async function startStk(p: StartStk) {
  if (!Number.isInteger(p.amount) || p.amount < 1) throw new StkError(400, 'The amount must be at least KES 1.');
  const creds = await credsFor(p.purpose, p.merchantId);
  const url = callbackUrl();

  // Row first, so a callback that races the HTTP response still finds it.
  const row = await prisma.stkPayment.create({
    data: {
      merchantId: p.merchantId, purpose: p.purpose, amount: p.amount, phone: p.phone,
      accountRef: p.accountRef.slice(0, 12), storeId: p.storeId ?? null, userId: p.userId ?? null,
      invoiceId: p.invoiceId ?? null, orderId: p.orderId ?? null,
    },
  });

  const ts = stkTimestamp();
  let r;
  try {
    r = await daraja(creds, '/mpesa/stkpush/v1/processrequest', {
      BusinessShortCode: creds.shortcode,
      Password: stkPassword(creds.shortcode, creds.passkey, ts),
      Timestamp: ts,
      TransactionType: creds.transactionType,
      Amount: p.amount,
      PartyA: p.phone,
      PartyB: creds.partyB,
      PhoneNumber: p.phone,
      CallBackURL: url,
      AccountReference: p.accountRef.slice(0, 12),
      TransactionDesc: p.description.slice(0, 13),
    });
  } catch (e) {
    await prisma.stkPayment.update({ where: { id: row.id }, data: { status: 'FAILED', resultDesc: 'Could not reach M-Pesa', completedAt: new Date() } });
    throw e instanceof StkError ? e : new StkError(502, 'Could not reach M-Pesa. Try again.');
  }

  if (!r.ok || String(r.json?.ResponseCode) !== '0') {
    const why = r.json?.errorMessage || r.json?.ResponseDescription || 'M-Pesa rejected the request.';
    console.error('[mpesa] stk push rejected', r.status, r.json);
    await prisma.stkPayment.update({ where: { id: row.id }, data: { status: 'FAILED', resultDesc: String(why).slice(0, 250), completedAt: new Date() } });
    throw new StkError(502, `M-Pesa could not send the prompt: ${why}`);
  }

  return prisma.stkPayment.update({
    where: { id: row.id },
    data: { checkoutRequestId: r.json.CheckoutRequestID, merchantRequestId: r.json.MerchantRequestID },
  });
}

// ── Settle ────────────────────────────────────────────────────────────
type Tx = Prisma.TransactionClient;

/**
 * Records the outcome of a prompt, exactly once. Callbacks are retried by Safaricom and the status poll can race
 * them, so the PENDING → final flip is the guard: only the call that wins it settles the invoice / order.
 * Returns true when this call did the settling.
 */
export async function applyStkOutcome(
  checkoutRequestId: string,
  r: { outcome: StkOutcome; resultCode: number | null; resultDesc: string; receipt?: string | null; amount?: number | null; fromQuery?: boolean },
): Promise<boolean> {
  const now = new Date();
  const settled = await prisma.$transaction(async (tx: Tx) => {
    const stk = await tx.stkPayment.findUnique({ where: { checkoutRequestId } });
    if (!stk) return false;

    let outcome = r.outcome;
    let desc = r.resultDesc;
    // A success for a different amount than we asked for is never trusted: someone needs to look at it.
    if (outcome === 'SUCCESS' && r.amount != null && Math.round(r.amount) !== stk.amount) {
      console.error('[mpesa] AMOUNT MISMATCH', { id: stk.id, asked: stk.amount, reported: r.amount, receipt: r.receipt });
      outcome = 'FAILED';
      desc = `Amount mismatch (asked KES ${stk.amount}, M-Pesa reported KES ${r.amount}, receipt ${r.receipt ?? '?'}). Needs manual review.`;
    }

    const won = await tx.stkPayment.updateMany({
      // Safaricom's success callback is proof of payment, so it also overrides an earlier failure (never a success).
      where: { id: stk.id, status: outcome === 'SUCCESS' && !r.fromQuery ? { not: 'SUCCESS' } : 'PENDING' },
      data: {
        status: outcome, resultCode: r.resultCode, resultDesc: desc.slice(0, 250),
        mpesaReceipt: outcome === 'SUCCESS' ? (r.receipt ?? null) : null, completedAt: now,
      },
    });
    if (won.count === 0) return false;
    if (outcome !== 'SUCCESS') return false;

    if (stk.purpose === 'INVOICE' && stk.invoiceId) {
      try {
        await settleInvoice(tx, stk.invoiceId, r.receipt ?? `STK-${stk.id.slice(-8).toUpperCase()}`, now);
      } catch (e) {
        // e.g. the invoice was voided while the customer was paying. The money is real, so keep the STK row as SUCCESS
        // (never roll it back) and leave a note for the platform admin to refund or re-apply it.
        console.error('[mpesa] paid but could not settle invoice', stk.invoiceId, e);
        await tx.stkPayment.update({ where: { id: stk.id }, data: { resultDesc: `Paid, but the invoice could not be settled: ${(e as Error).message}. Needs manual review.`.slice(0, 250) } });
        return false;
      }
      // a manual request for the same invoice is now moot
      await tx.paymentRequest.updateMany({ where: { invoiceId: stk.invoiceId, status: 'PENDING' }, data: { status: 'CONFIRMED', notes: 'Paid by STK Push' } });
    }
    if (stk.purpose === 'ORDER' && stk.orderId) {
      await tx.order.updateMany({
        where: { id: stk.orderId, merchantId: stk.merchantId, paidAt: null },
        data: { paidAt: now, paymentRef: r.receipt ?? null, paymentMethod: 'MOBILE_MONEY' },
      });
    }
    return stk.purpose === 'INVOICE';
  }, { maxWait: 10_000, timeout: 20_000 });

  if (settled) afterBillingChange();
  return settled;
}

export async function applyCallback(cb: ParsedCallback) {
  return applyStkOutcome(cb.checkoutRequestId, {
    outcome: outcomeFor(cb.resultCode), resultCode: cb.resultCode, resultDesc: cb.resultDesc || friendlyResult(cb.resultCode),
    receipt: cb.receipt, amount: cb.amount,
  });
}

// ── Ask Safaricom (when the callback is late or never arrives) ─────────
const STILL_PROCESSING = '500.001.1001';
const STK_GIVE_UP_MS = 5 * 60_000;

/**
 * Re-reads a PENDING prompt. The query API confirms the result but does not return the M-Pesa receipt,
 * so a payment confirmed this way is recorded without one (the callback, if it ever arrives, finds it already settled).
 */
export async function refreshPending(stkId: string, merchantId: string) {
  const stk = await prisma.stkPayment.findFirst({ where: { id: stkId, merchantId } });
  if (!stk || stk.status !== 'PENDING' || !stk.checkoutRequestId) return stk;
  const age = Date.now() - stk.createdAt.getTime();
  if (age < 20_000) return stk; // give the callback a head start

  try {
    const creds = await credsFor(stk.purpose, stk.merchantId);
    const ts = stkTimestamp();
    const r = await daraja(creds, '/mpesa/stkpushquery/v1/query', {
      BusinessShortCode: creds.shortcode,
      Password: stkPassword(creds.shortcode, creds.passkey, ts),
      Timestamp: ts,
      CheckoutRequestID: stk.checkoutRequestId,
    });
    if (r.json?.errorCode === STILL_PROCESSING) return stk;
    // 4999 = "still under processing": not a result, so leave the prompt PENDING
    if (r.ok && r.json?.ResultCode != null && Number(r.json.ResultCode) !== 4999) {
      const code = Number(r.json.ResultCode);
      await applyStkOutcome(stk.checkoutRequestId, {
        outcome: outcomeFor(code), resultCode: code, resultDesc: r.json.ResultDesc || friendlyResult(code), fromQuery: true,
      });
    }
  } catch (e) {
    console.error('[mpesa] status query failed', e);
  }

  const again = await prisma.stkPayment.findUnique({ where: { id: stk.id } });
  if (again?.status === 'PENDING' && age > STK_GIVE_UP_MS && again.checkoutRequestId) {
    await applyStkOutcome(again.checkoutRequestId, { outcome: 'TIMEOUT', resultCode: 1037, resultDesc: 'No answer from the customer.' });
    return prisma.stkPayment.findUnique({ where: { id: stk.id } });
  }
  return again;
}

/** Safe-to-return view of a prompt for the browser. */
export const stkView = (s: { id: string; status: string; amount: number; resultCode: number | null; resultDesc: string | null; mpesaReceipt: string | null; claimedAt: Date | null }) => ({
  id: s.id,
  status: s.status,
  amount: s.amount,
  receipt: s.mpesaReceipt,
  claimed: Boolean(s.claimedAt),
  message: s.status === 'PENDING' ? 'Waiting for the customer to enter their M-Pesa PIN…' : friendlyResult(s.resultCode, s.resultDesc),
});
