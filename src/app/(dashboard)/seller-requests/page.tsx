'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Loader2, Mail, MessageCircle, Phone, Save } from 'lucide-react';
import { useCurrentUser } from '@/lib/hooks/use-users';

type Status = 'NEW' | 'CONTACTED' | 'ACCEPTED' | 'DECLINED';
type Row = {
  id: string; ref: string; name: string; phone: string; email: string | null; businessName: string | null; location: string;
  offering: string; quantity: string | null; priceNote: string | null; message: string | null; status: Status;
  internalNotes: string | null; createdAt: string; supplier: { id: string; name: string } | null;
};

const fmt = (iso: string) => new Date(iso).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Nairobi' });
const TABS: [Status | 'all', string][] = [['NEW', 'New'], ['CONTACTED', 'Contacted'], ['ACCEPTED', 'Accepted'], ['DECLINED', 'Declined'], ['all', 'All']];
const BADGE: Record<Status, string> = {
  NEW: 'bg-blue-100 text-blue-800', CONTACTED: 'bg-amber-100 text-amber-800', ACCEPTED: 'bg-green-100 text-green-800', DECLINED: 'bg-gray-200 text-gray-700',
};
const waNumber = (raw: string) => { const d = raw.replace(/\D/g, ''); return d.startsWith('0') ? '254' + d.slice(1) : d; };

export default function SellerRequestsPage() {
  const { data: me, isLoading: meLoading } = useCurrentUser();
  const allowed = !!me && (me.isSuperAdmin || me.permissions.includes('suppliers.manage'));
  const [tab, setTab] = useState<Status | 'all'>('NEW');
  const [openId, setOpenId] = useState<string | null>(null);
  const qc = useQueryClient();

  const { data, isLoading } = useQuery<{ data: Row[]; counts: Partial<Record<Status, number>> }>({
    queryKey: ['seller-inquiries', tab],
    queryFn: async () => {
      const res = await fetch(`/api/seller-inquiries?status=${tab}`);
      if (!res.ok) throw new Error('Failed to load applications');
      return res.json();
    },
    enabled: allowed,
    refetchInterval: 60_000,
  });
  const rows = data?.data ?? [];
  const counts = data?.counts ?? {};

  const refresh = () => { qc.invalidateQueries({ queryKey: ['seller-inquiries'] }); qc.invalidateQueries({ queryKey: ['notifications'] }); };
  const patch = useMutation({
    mutationFn: async ({ id, body }: { id: string; body: Record<string, unknown> }) => {
      const res = await fetch(`/api/seller-inquiries/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Could not update');
    },
    onSuccess: refresh,
  });
  const convert = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/seller-inquiries/${id}/convert`, { method: 'POST' });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? 'Could not add the supplier');
      return d as { name: string; linkedExisting: boolean };
    },
    onSuccess: refresh,
  });

  if (meLoading) return <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 text-blue-600 animate-spin" /></div>;
  if (!allowed) return <div className="p-6 text-gray-600">You don&apos;t have access to seller requests.</div>;

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Seller requests</h1>
          <p className="text-gray-600 mt-1">People who applied through “Sell with us” on your online store</p>
        </div>
        <Link href="/settings?tab=store" className="text-sm text-blue-600 hover:underline">Edit the “Sell with us” section</Link>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map(([v, label]) => (
          <button key={v} onClick={() => setTab(v)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium border ${tab === v ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}>
            {label}{v !== 'all' && counts[v] ? <span className="ml-1.5 opacity-80">({counts[v]})</span> : null}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 text-blue-600 animate-spin" /></div>
      ) : rows.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-lg p-10 text-center text-gray-500">
          Nothing here yet. Turn on “Sell with us” under Settings → Online Store and share your store link.
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <div key={r.id} className="bg-white border border-gray-200 rounded-lg">
              <button onClick={() => setOpenId(openId === r.id ? null : r.id)} className="w-full text-left px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-mono text-xs text-gray-600">{r.ref}</span>
                <span className="font-semibold text-gray-900">{r.businessName || r.name}</span>
                <span className="text-sm text-gray-600">{r.location}</span>
                <span className="text-sm text-gray-700 truncate max-w-xs">{r.offering}</span>
                <span className="text-xs text-gray-500 ml-auto">{fmt(r.createdAt)}</span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${BADGE[r.status]}`}>{r.status[0] + r.status.slice(1).toLowerCase()}</span>
              </button>

              {openId === r.id && (
                <Detail row={r} busy={patch.isPending || convert.isPending}
                  onStatus={(status) => patch.mutate({ id: r.id, body: { status } })}
                  onNotes={(internalNotes) => patch.mutate({ id: r.id, body: { internalNotes } })}
                  onConvert={() => convert.mutate(r.id)}
                  error={(patch.error as Error | null)?.message ?? (convert.error as Error | null)?.message ?? null}
                  note={convert.isSuccess && convert.data && openId === r.id ? (convert.data.linkedExisting ? `Linked to your existing supplier “${convert.data.name}”.` : `Added “${convert.data.name}” to Suppliers.`) : null} />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Detail({ row: r, busy, error, note, onStatus, onNotes, onConvert }: {
  row: Row; busy: boolean; error: string | null; note: string | null;
  onStatus: (s: Status) => void; onNotes: (n: string) => void; onConvert: () => void;
}) {
  const [notes, setNotes] = useState(r.internalNotes ?? '');
  useEffect(() => setNotes(r.internalNotes ?? ''), [r.internalNotes]);

  const line = (k: string, v?: string | null) => (v ? <p className="text-sm"><span className="text-gray-600">{k}: </span><span className="text-gray-900">{v}</span></p> : null);

  return (
    <div className="border-t border-gray-200 px-4 py-4 grid lg:grid-cols-2 gap-5">
      <div className="space-y-2">
        {line('Name', r.name)}{line('Business', r.businessName)}{line('Phone', r.phone)}{line('Email', r.email)}{line('Location', r.location)}
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm whitespace-pre-wrap text-gray-900 mt-2"><strong>Wants to sell:</strong>{'\n'}{r.offering}</div>
        {line('Quantity', r.quantity)}{line('Asking price', r.priceNote)}{line('Message', r.message)}

        <div className="flex flex-wrap gap-2 pt-2">
          <a href={`tel:${r.phone.replace(/\s/g, '')}`} className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50"><Phone className="w-4 h-4" /> Call</a>
          <a href={`https://wa.me/${waNumber(r.phone)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50"><MessageCircle className="w-4 h-4" /> WhatsApp</a>
          {r.email && <a href={`mailto:${r.email}?subject=${encodeURIComponent(`Your application (${r.ref})`)}`} className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50"><Mail className="w-4 h-4" /> Email</a>}
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <p className="text-sm font-semibold text-gray-800 mb-1.5">Status</p>
          <div className="flex flex-wrap gap-2">
            {(['NEW', 'CONTACTED', 'ACCEPTED', 'DECLINED'] as Status[]).map((s) => (
              <button key={s} disabled={busy || r.status === s} onClick={() => onStatus(s)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border ${r.status === s ? `${BADGE[s]} border-transparent` : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}>
                {s[0] + s.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-sm font-semibold text-gray-800 mb-1.5">Private notes <span className="font-normal text-gray-500">(only your staff see these)</span></p>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={2000}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500" />
          <button disabled={busy || notes === (r.internalNotes ?? '')} onClick={() => onNotes(notes)}
            className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"><Save className="w-4 h-4" /> Save notes</button>
        </div>

        <div className="border-t border-gray-200 pt-4">
          {r.supplier ? (
            <p className="text-sm text-green-700 flex items-center gap-1.5"><Building2 className="w-4 h-4" /> Supplier: <Link href="/suppliers" className="underline">{r.supplier.name}</Link></p>
          ) : (
            <button disabled={busy} onClick={onConvert} className="inline-flex items-center gap-1.5 px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-semibold hover:bg-green-700 disabled:opacity-50">
              <Building2 className="w-4 h-4" /> Add as supplier
            </button>
          )}
          {note && <p className="text-sm text-green-700 mt-2">{note}</p>}
          {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
        </div>
      </div>
    </div>
  );
}
