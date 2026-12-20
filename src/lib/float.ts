// src/lib/float.ts — M-Pesa agent float rules. Pure (no DB), safe on client and server.
// One float per store, shared by every attendant. Amounts are KES with 2 decimals.

export type AgentTxnType =
  | 'DEPOSIT' | 'WITHDRAWAL'
  | 'FLOAT_BUY_CASH' | 'FLOAT_SELL_CASH'
  | 'FLOAT_BUY_BANK' | 'FLOAT_SELL_BANK'
  | 'CASH_TO_BANK' | 'BANK_TO_CASH'
  | 'COMMISSION' | 'OTHER_CASH_IN' | 'OTHER_CASH_OUT';

/** +1 / -1 / 0: how a transaction of this type moves the cash drawer and the M-Pesa float. */
export const TXN_EFFECT: Record<AgentTxnType, { cash: -1 | 0 | 1; float: -1 | 0 | 1 }> = {
  DEPOSIT:         { cash: +1, float: -1 },
  WITHDRAWAL:      { cash: -1, float: +1 },
  FLOAT_BUY_CASH:  { cash: -1, float: +1 },
  FLOAT_SELL_CASH: { cash: +1, float: -1 },
  FLOAT_BUY_BANK:  { cash: 0,  float: +1 },
  FLOAT_SELL_BANK: { cash: 0,  float: -1 },
  CASH_TO_BANK:    { cash: -1, float: 0 },
  BANK_TO_CASH:    { cash: +1, float: 0 },
  COMMISSION:      { cash: 0,  float: +1 },
  OTHER_CASH_IN:   { cash: +1, float: 0 },
  OTHER_CASH_OUT:  { cash: -1, float: 0 },
};

export const TXN_LABELS: Record<AgentTxnType, string> = {
  DEPOSIT: 'Customer deposit',
  WITHDRAWAL: 'Customer withdrawal',
  FLOAT_BUY_CASH: 'Buy float (cash)',
  FLOAT_SELL_CASH: 'Sell float (cash)',
  FLOAT_BUY_BANK: 'Bank → float',
  FLOAT_SELL_BANK: 'Float → bank',
  CASH_TO_BANK: 'Cash banked',
  BANK_TO_CASH: 'Cash from bank',
  COMMISSION: 'Commission',
  OTHER_CASH_IN: 'Other cash in',
  OTHER_CASH_OUT: 'Other cash out',
};

export const TXN_HINTS: Record<AgentTxnType, string> = {
  DEPOSIT: 'Cash up, float down',
  WITHDRAWAL: 'Cash down, float up',
  FLOAT_BUY_CASH: 'Paid cash for more float',
  FLOAT_SELL_CASH: 'Sold float for cash',
  FLOAT_BUY_BANK: 'Float up, cash unchanged',
  FLOAT_SELL_BANK: 'Float down, cash unchanged',
  CASH_TO_BANK: 'Cash taken to the bank',
  BANK_TO_CASH: 'Cash withdrawn from the bank',
  COMMISSION: 'Commission credited to float',
  OTHER_CASH_IN: 'Cash into the drawer',
  OTHER_CASH_OUT: 'Cash out that is not a recorded expense (cash expenses are taken off automatically)',
};

/** Groups for the entry form. */
export const TXN_GROUPS: { label: string; types: AgentTxnType[] }[] = [
  { label: 'Customer', types: ['DEPOSIT', 'WITHDRAWAL'] },
  { label: 'Float', types: ['FLOAT_BUY_CASH', 'FLOAT_SELL_CASH', 'COMMISSION'] },
  { label: 'Bank', types: ['FLOAT_BUY_BANK', 'FLOAT_SELL_BANK', 'CASH_TO_BANK', 'BANK_TO_CASH'] },
  { label: 'Other', types: ['OTHER_CASH_IN', 'OTHER_CASH_OUT'] },
];

/** Transaction types that carry an M-Pesa / bank reference worth capturing. */
export const NEEDS_REFERENCE: AgentTxnType[] = [
  'DEPOSIT', 'WITHDRAWAL', 'FLOAT_BUY_CASH', 'FLOAT_SELL_CASH', 'FLOAT_BUY_BANK', 'FLOAT_SELL_BANK', 'CASH_TO_BANK', 'BANK_TO_CASH',
];
export const NEEDS_PHONE: AgentTxnType[] = ['DEPOSIT', 'WITHDRAWAL'];
export const BANK_TYPES: AgentTxnType[] = ['FLOAT_BUY_BANK', 'FLOAT_SELL_BANK', 'CASH_TO_BANK', 'BANK_TO_CASH'];

export const isAgentTxnType = (v: unknown): v is AgentTxnType =>
  typeof v === 'string' && v in TXN_EFFECT;

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface TxnLike { type: AgentTxnType; amount: number | string; voidedAt?: Date | string | null }

export interface FloatTotals {
  cashIn: number;       // cash that entered the drawer from agent transactions
  cashOut: number;
  floatIn: number;
  floatOut: number;
  cashDelta: number;    // net movement of the drawer
  floatDelta: number;   // net movement of the float
  deposits: number;
  withdrawals: number;
  commission: number;
  bankedCash: number;   // cash taken to the bank
  bankCashDrawn: number;// cash drawn from the bank
  bankToFloat: number;
  floatToBank: number;
  count: number;
}

/** Totals for the live (non-voided) transactions of a session. */
export function totalsFor(txns: TxnLike[]): FloatTotals {
  const t: FloatTotals = {
    cashIn: 0, cashOut: 0, floatIn: 0, floatOut: 0, cashDelta: 0, floatDelta: 0,
    deposits: 0, withdrawals: 0, commission: 0, bankedCash: 0, bankCashDrawn: 0, bankToFloat: 0, floatToBank: 0, count: 0,
  };
  for (const x of txns) {
    if (x.voidedAt) continue;
    const amt = Number(x.amount);
    const e = TXN_EFFECT[x.type];
    t.count++;
    if (e.cash > 0) t.cashIn += amt; else if (e.cash < 0) t.cashOut += amt;
    if (e.float > 0) t.floatIn += amt; else if (e.float < 0) t.floatOut += amt;
    if (x.type === 'DEPOSIT') t.deposits += amt;
    if (x.type === 'WITHDRAWAL') t.withdrawals += amt;
    if (x.type === 'COMMISSION') t.commission += amt;
    if (x.type === 'CASH_TO_BANK') t.bankedCash += amt;
    if (x.type === 'BANK_TO_CASH') t.bankCashDrawn += amt;
    if (x.type === 'FLOAT_BUY_BANK') t.bankToFloat += amt;
    if (x.type === 'FLOAT_SELL_BANK') t.floatToBank += amt;
  }
  t.cashDelta = t.cashIn - t.cashOut;
  t.floatDelta = t.floatIn - t.floatOut;
  for (const k of Object.keys(t) as (keyof FloatTotals)[]) t[k] = round2(t[k]);
  return t;
}

/**
 * What the drawer and the float SHOULD hold right now / at close.
 *   expected cash  = opening cash + POS cash sales + agent cash movements − cash expenses paid from this store's till
 *   expected float = opening float + agent float movements
 * M-Pesa STK Push receipts are NOT in either number: they are paid to the till / paybill, not into the drawer or the agent float.
 * They are reported next to the balances (stkCollected) so the day can still be tied back to the M-Pesa statement.
 */
export function expectedBalances(p: {
  openingCash: number; openingFloat: number; cashSales: number; totals: FloatTotals; cashExpenses?: number;
}) {
  return {
    expectedCash: round2(p.openingCash + p.cashSales + p.totals.cashDelta - (p.cashExpenses ?? 0)),
    expectedFloat: round2(p.openingFloat + p.totals.floatDelta),
  };
}

/** counted − expected. Negative = short, positive = over. */
export const variance = (counted: number, expected: number) => round2(counted - expected);
