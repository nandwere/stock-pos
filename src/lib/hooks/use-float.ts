import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchJson } from './fetch-json';
import type { AgentTxnType, FloatTotals } from '@/lib/float';

export interface FloatTxn {
  id: string; type: AgentTxnType; amount: string; reference: string | null; customerPhone: string | null;
  notes: string | null; createdAt: string; voidedAt: string | null; voidReason: string | null;
  user: { id: string; name: string };
}
export interface FloatSessionRow {
  id: string; storeId: string; status: 'OPEN' | 'CLOSED'; openedAt: string; closedAt: string | null;
  openingCash: string; openingFloat: string; closingCash: string | null; closingFloat: string | null;
  cashVariance: string | null; floatVariance: string | null; notes: string | null;
  store: { id: string; name: string }; openedBy: { id: string; name: string }; closedBy: { id: string; name: string } | null;
  transactions: FloatTxn[];
}
export interface FloatSummary {
  session: FloatSessionRow; totals: FloatTotals; cashSales: number; expectedCash: number; expectedFloat: number;
  attendants: { userId: string; name: string; count: number; deposits: number; withdrawals: number }[];
  stkUnclaimedCount: number;
  cashExpenses: number;
  stkUnclaimed: number;
  stkCollected: number;
}
export interface FloatState {
  storeId: string; current: FloatSummary | null;
  lastClosed: { id: string; closedAt: string; closingCash: string; closingFloat: string } | null;  // number of unclaimed STK transactions (MPESA) that have been recorded but not yet confirmed by the attendant
  can: { record: boolean; view: boolean; manage: boolean };
}
export interface FloatHistoryRow {
  id: string; status: 'OPEN' | 'CLOSED'; openedAt: string; closedAt: string | null;
  openingCash: string; openingFloat: string; closingCash: string | null; closingFloat: string | null;
  expectedCash: string | null; expectedFloat: string | null; cashVariance: string | null; floatVariance: string | null;
  openedBy: { name: string }; closedBy: { name: string } | null; _count: { transactions: number };
}

export const useFloat = (storeId: string | null) =>
  useQuery({
    queryKey: ['float', storeId],
    queryFn: () => fetchJson<FloatState>(`/api/float?storeId=${storeId}`),
    enabled: !!storeId,
    refetchInterval: 30_000, // another attendant on the same float may be recording too
  });

export interface Paged { total: number; page: number; pages: number; pageSize: number }

export const useFloatHistory = (storeId: string | null, page: number) =>
  useQuery({
    queryKey: ['float-history', storeId, page],
    queryFn: () => fetchJson<Paged & { sessions: FloatHistoryRow[] }>(`/api/float/sessions?storeId=${storeId}&page=${page}`),
    enabled: !!storeId,
    placeholderData: keepPreviousData,
  });

export interface FloatTxnPage extends Paged {
  transactions: FloatTxn[];
  users: { id: string; name: string }[];
  totals: { deposits: number; withdrawals: number; commission: number; cashDelta: number; floatDelta: number };
  from: string; to: string; tz: string; canView: boolean;
}

export const useFloatTxns = (storeId: string | null, params: Record<string, string>) => {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return useQuery({
    queryKey: ['float-txns', storeId, qs],
    queryFn: () => fetchJson<FloatTxnPage>(`/api/float/transactions?storeId=${storeId}&${qs}`),
    enabled: !!storeId,
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  });
};

function useFloatMutation<T>(fn: (v: T) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['float'] });
      qc.invalidateQueries({ queryKey: ['float-history'] });
      qc.invalidateQueries({ queryKey: ['float-txns'] });
    },
  });
}

const post = (url: string, body: unknown) => fetchJson(url, { method: 'POST', body: JSON.stringify(body) });

export const useOpenFloat = () =>
  useFloatMutation((v: { storeId: string; openingCash: number; openingFloat: number }) => post('/api/float/sessions', v));
export const useCloseFloat = () =>
  useFloatMutation((v: { id: string; closingCash: number; closingFloat: number; notes?: string }) =>
    post(`/api/float/sessions/${v.id}/close`, v));
export const useRecordTxn = () =>
  useFloatMutation((v: { storeId: string; type: AgentTxnType; amount: number; reference?: string; customerPhone?: string; notes?: string; force?: boolean }) =>
    post('/api/float/transactions', v));
export const useVoidTxn = () =>
  useFloatMutation((v: { id: string; reason: string }) => post(`/api/float/transactions/${v.id}/void`, { reason: v.reason }));
