import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchJson } from './fetch-json';

export interface LoyaltyProgramData {
  isEnabled: boolean; spendPerPoint: number; pointValue: number; minRedeemPoints: number; maxRedeemPercent: number;
}
export interface LoyaltyCustomer { id: string; name: string; phone: string; loyaltyPoints: number; lifetimePoints: number }
export interface LoyaltyCustomersData {
  customers: LoyaltyCustomer[];
  summary: { totalCustomers: number; customersWithPoints: number; outstandingPoints: number; liability: number };
}

export const useLoyaltyProgram = () =>
  useQuery({ queryKey: ['loyalty-program'], queryFn: () => fetchJson<LoyaltyProgramData>('/api/loyalty/program'), retry: false });

export function useSaveLoyaltyProgram() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: LoyaltyProgramData) => fetchJson<LoyaltyProgramData>('/api/loyalty/program', { method: 'PUT', body: JSON.stringify(body) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['loyalty-program'] }); qc.invalidateQueries({ queryKey: ['loyalty-customers'] }); },
  });
}

export const useLoyaltyCustomers = (q: string, enabled = true) =>
  useQuery({
    queryKey: ['loyalty-customers', q], enabled, retry: false,
    queryFn: () => fetchJson<LoyaltyCustomersData>(`/api/loyalty/customers?q=${encodeURIComponent(q)}`),
  });

export function useAdjustPoints() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, points, note }: { id: string; points: number; note: string }) =>
      fetchJson(`/api/loyalty/customers/${id}/adjust`, { method: 'POST', body: JSON.stringify({ points, note }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['loyalty-customers'] }),
  });
}