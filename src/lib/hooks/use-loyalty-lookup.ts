import { useQuery } from '@tanstack/react-query';
import { fetchJson } from './fetch-json';

export interface PosLoyaltyProgram { spendPerPoint: number; pointValue: number; minRedeemPoints: number; maxRedeemPercent: number }
export interface LookupData {
  program: PosLoyaltyProgram | null;
  customer: { id: string; name: string; loyaltyPoints: number } | null;
}

/** phone = '' returns just the program config (so the POS knows whether to show the loyalty block). */
export const useLoyaltyLookup = (phone: string) =>
  useQuery({
    queryKey: ['loyalty-lookup', phone],
    queryFn: () => fetchJson<LookupData>(`/api/loyalty/lookup${phone ? `?phone=${encodeURIComponent(phone)}` : ''}`),
    placeholderData: prev => prev,   // no flicker while a new phone is being looked up
    staleTime: 15_000,
    retry: false,
  });