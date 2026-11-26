'use client';
import { Store as StoreIcon } from 'lucide-react';
import { useStores } from '@/lib/hooks/use-stores';
import { useActiveStore } from '@/lib/stores/active-store';

/** The store this till is selling from. Falls back to the main store if the saved one is gone/inactive. */
export function useResolvedStore() {
  const { data } = useStores();
  const saved = useActiveStore(s => s.storeId);
  const stores = (data?.stores ?? []).filter(s => s.isActive);
  const storeId = stores.find(s => s.id === saved)?.id ?? stores.find(s => s.isDefault)?.id ?? stores[0]?.id ?? null;
  return { storeId, stores };
}

interface Props {
  /** Return false to cancel the switch (e.g. the cashier declined "this clears the cart"). */
  confirmSwitch?: () => boolean;
  /** Runs after the switch, e.g. clearCart(). Cart lines carry the old store's stock figures. */
  onSwitched?: () => void;
}

/** Renders nothing for single-store merchants, so their POS looks exactly as before. */
export function StoreSwitcher({ confirmSwitch, onSwitched }: Props) {
  const { storeId, stores } = useResolvedStore();
  const setStoreId = useActiveStore(s => s.setStoreId);
  if (stores.length < 2) return null;

  return (
    <label className="relative shrink-0 flex items-center gap-2 px-3 border border-gray-300 rounded-lg bg-white text-gray-700">
      <StoreIcon className="w-5 h-5" />
      <select value={storeId ?? ''} aria-label="Store"
        onChange={e => {
          if (e.target.value === storeId) return;
          if (confirmSwitch && !confirmSwitch()) return;
          setStoreId(e.target.value);
          onSwitched?.();
        }}
        className="bg-transparent py-3 pr-1 font-medium focus:outline-none">
        {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    </label>
  );
}