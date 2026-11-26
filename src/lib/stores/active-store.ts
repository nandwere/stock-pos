import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface ActiveStoreState { storeId: string | null; setStoreId: (id: string | null) => void }

export const useActiveStore = create<ActiveStoreState>()(
  persist(set => ({ storeId: null, setStoreId: id => set({ storeId: id }) }), { name: 'active-store' }),
);