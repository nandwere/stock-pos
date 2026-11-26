import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchJson } from './fetch-json';

export interface StoreRow {
  id: string; name: string; address: string | null; phone: string | null;
  isDefault: boolean; isActive: boolean; _count: { users: number };
}
export interface StoresData { stores: StoreRow[]; limit: number | null; used: number; planName: string }

export const useStores = () =>
  useQuery({ queryKey: ['stores'], queryFn: () => fetchJson<StoresData>('/api/stores') });

export function useSaveStore() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id?: string; name?: string; address?: string; phone?: string; isActive?: boolean }) =>
      fetchJson(id ? `/api/stores/${id}` : '/api/stores', { method: id ? 'PATCH' : 'POST', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['stores'] }),
  });
}