// components/customers/CustomerDrawer.tsx
'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X, Plus, Minus } from 'lucide-react';

const typeStyle: Record<string, string> = {
    EARN: 'bg-green-50 text-green-700',
    REDEEM: 'bg-purple-50 text-purple-700',
    ADJUST: 'bg-amber-50 text-amber-700',
    EARN_REVERSAL: 'bg-red-50 text-red-700',
    REDEEM_REFUND: 'bg-blue-50 text-blue-700',
};
export function CustomerDrawer({ customerId, onClose }: { customerId: string; onClose: () => void }) {
    const qc = useQueryClient();
    const [points, setPoints] = useState('');
    const [reason, setReason] = useState('');
    const [sign, setSign] = useState<1 | -1>(1);

    const { data, isLoading } = useQuery({
        queryKey: ['customer-history', customerId],
        queryFn: async () => {
            const res = await fetch(`/api/customers/${customerId}/history`);
            if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Failed to load');
            return res.json();
        },
    });

    const adjust = useMutation({
        mutationFn: async () => {
            const res = await fetch(`/api/customers/${customerId}/adjust`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ points: sign * Math.floor(Number(points)), reason }),
            });
            const body = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(body.error || 'Adjustment failed');
            return body;
        },
        onSuccess: () => {
            setPoints(''); setReason('');
            qc.invalidateQueries({ queryKey: ['customer-history', customerId] });
            qc.invalidateQueries({ queryKey: ['customers'] });
        },
    });

    const c = data?.customer;
    const canSubmit = Number(points) > 0 && reason.trim().length >= 3 && !adjust.isPending;

    return (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
            <div className="w-full max-w-md bg-white h-full overflow-y-auto text-gray-700" onClick={e => e.stopPropagation()}>
                <div className="p-5 border-b flex items-start justify-between">
                    <div>
                        <h2 className="text-lg font-bold text-gray-900">{c?.name ?? 'Customer'}</h2>
                        <p className="text-sm text-gray-500">{c?.phone}</p>
                    </div>
                    <button onClick={onClose}><X className="w-5 h-5" /></button>
                </div>

                {isLoading ? (
                    <div className="p-10 text-center text-gray-400">Loading…</div>
                ) : (
                    <div className="p-5 space-y-6">
                        <div className="grid grid-cols-2 gap-3">
                            <div className="bg-purple-50 rounded-lg p-3">
                                <div className="text-xs text-gray-500">Balance</div>
                                <div className="text-2xl font-bold text-purple-700">{c.loyaltyPoints.toLocaleString()}</div>
                            </div>
                            <div className="bg-gray-50 rounded-lg p-3">
                                <div className="text-xs text-gray-500">Lifetime earned</div>
                                <div className="text-2xl font-bold text-gray-800">{c.lifetimePoints.toLocaleString()}</div>
                            </div>
                        </div>

                        <div className="border border-gray-200 rounded-lg p-4 space-y-3">
                            <div className="text-sm font-semibold text-gray-800">Adjust points</div>
                            <div className="flex gap-2">
                                <div className="flex border border-gray-300 rounded-lg overflow-hidden">
                                    <button type="button" onClick={() => setSign(1)}
                                        className={`px-3 ${sign === 1 ? 'bg-green-100 text-green-700' : ''}`}><Plus className="w-4 h-4" /></button>
                                    <button type="button" onClick={() => setSign(-1)}
                                        className={`px-3 ${sign === -1 ? 'bg-red-100 text-red-700' : ''}`}><Minus className="w-4 h-4" /></button>
                                </div>
                                <input type="number" min={1} value={points} onChange={e => setPoints(e.target.value)} placeholder="Points"
                                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                            </div>
                            <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Reason (required)"
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                            {adjust.error && <p className="text-xs text-red-500">{(adjust.error as Error).message}</p>}
                            <button onClick={() => adjust.mutate()} disabled={!canSubmit}
                                className="w-full py-2 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 disabled:bg-gray-300">
                                {adjust.isPending ? 'Saving…' : 'Apply adjustment'}
                            </button>
                        </div>

                        <div>
                            <div className="text-sm font-semibold text-gray-800 mb-2">History</div>
                            {data.transactions.length === 0 ? (
                                <p className="text-sm text-gray-400">No points activity recorded yet.</p>
                            ) : (
                                <ul className="divide-y divide-gray-100">
                                    {data.transactions.map((t: any) => (
                                        <li key={t.id} className="py-3 flex items-start justify-between gap-3">
                                            <div>
                                                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${typeStyle[t.type]}`}>
                                                    {t.type.replace('_', ' ')}
                                                </span>
                                                <div className="text-xs text-gray-500 mt-1">
                                                    {new Date(t.createdAt).toLocaleString()}
                                                    {t.saleNumber ? ` · ${t.saleNumber}` : ''}
                                                    {t.note ? ` · ${t.note}` : ''}
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className={`font-semibold ${t.points > 0 ? 'text-green-600' : 'text-red-600'}`}>
                                                    {t.points > 0 ? '+' : ''}{t.points.toLocaleString()}
                                                </div>
                                                <div className="text-xs text-gray-400">bal {t.balanceAfter.toLocaleString()}</div>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}