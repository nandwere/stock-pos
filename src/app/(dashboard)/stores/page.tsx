'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Store as StoreIcon, Plus, Pencil, X, Loader2, Users } from 'lucide-react';
import { useStores, useSaveStore, type StoreRow } from '@/lib/hooks/use-stores';

function StoreModal({ store, onClose }: { store: StoreRow | null; onClose: () => void }) {
  const save = useSaveStore();
  const [name, setName] = useState(store?.name ?? '');
  const [address, setAddress] = useState(store?.address ?? '');
  const [phone, setPhone] = useState(store?.phone ?? '');
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await save.mutateAsync({ id: store?.id, name, address, phone });
      onClose();
    } catch (err: any) { setError(err.message); }
  }

  const input = 'w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <form onSubmit={submit} className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <h2 className="text-lg font-bold text-gray-900">{store ? 'Edit store' : 'Add store'}</h2>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-6 space-y-4">
          <label className="block text-sm font-medium text-gray-700">Store name
            <input value={name} onChange={e => setName(e.target.value)} className={`${input} mt-1`} placeholder="e.g. Westlands branch" autoFocus />
          </label>
          <label className="block text-sm font-medium text-gray-700">Address <span className="text-gray-400 font-normal">(optional)</span>
            <input value={address} onChange={e => setAddress(e.target.value)} className={`${input} mt-1`} />
          </label>
          <label className="block text-sm font-medium text-gray-700">Phone <span className="text-gray-400 font-normal">(optional)</span>
            <input value={phone} onChange={e => setPhone(e.target.value)} className={`${input} mt-1`} inputMode="tel" />
          </label>
          {error && <p className="text-sm text-red-600 font-medium">{error}</p>}
          <button type="submit" disabled={save.isPending || name.trim().length < 2}
            className="w-full py-3 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center gap-2">
            {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
            {store ? 'Save changes' : 'Create store'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function StoresPage() {
  const { data, isLoading, error } = useStores();
  const save = useSaveStore();
  const [editing, setEditing] = useState<StoreRow | 'new' | null>(null);
  const [rowError, setRowError] = useState('');

  const atLimit = !!data && data.limit !== null && data.used >= data.limit;

  async function toggle(s: StoreRow) {
    setRowError('');
    try { await save.mutateAsync({ id: s.id, isActive: !s.isActive }); }
    catch (e: any) { setRowError(`${s.name}: ${e.message}`); }
  }

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Stores</h1>
          {data && (
            <p className="text-sm text-gray-500 mt-1">
              {data.used} of {data.limit === null ? 'unlimited' : data.limit} stores used on the {data.planName} plan
            </p>
          )}
        </div>
        {atLimit ? (
          <Link href="/upgrade" className="px-4 py-2.5 rounded-lg text-sm font-semibold border border-blue-300 text-blue-700 hover:bg-blue-50">
            Upgrade to add more stores
          </Link>
        ) : (
          <button onClick={() => setEditing('new')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700">
            <Plus className="w-4 h-4" /> Add store
          </button>
        )}
      </div>

      {rowError && <p className="text-sm text-red-600 font-medium">{rowError}</p>}
      {isLoading && <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 text-blue-600 animate-spin" /></div>}
      {error && <p className="text-sm text-red-600">{(error as Error).message}</p>}

      <div className="space-y-3">
        {data?.stores.map(s => (
          <div key={s.id} className={`bg-white rounded-xl border border-gray-200 p-5 flex flex-wrap items-center gap-4 ${s.isActive ? '' : 'opacity-60'}`}>
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
              <StoreIcon className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-[200px]">
              <div className="flex items-center gap-2">
                <p className="font-semibold text-gray-900">{s.name}</p>
                {s.isDefault && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">Main</span>}
                {!s.isActive && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">Inactive</span>}
              </div>
              <p className="text-sm text-gray-500 mt-0.5">{[s.address, s.phone].filter(Boolean).join(' · ') || 'No address or phone'}</p>
            </div>
            <span className="inline-flex items-center gap-1 text-sm text-gray-500"><Users className="w-4 h-4" />{s._count.users}</span>
            <div className="flex items-center gap-2">
              <button onClick={() => setEditing(s)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50">
                <Pencil className="w-3.5 h-3.5" /> Edit
              </button>
              {!s.isDefault && (
                <button onClick={() => toggle(s)} disabled={save.isPending}
                  className="px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50">
                  {s.isActive ? 'Deactivate' : 'Activate'}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {editing && <StoreModal store={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}