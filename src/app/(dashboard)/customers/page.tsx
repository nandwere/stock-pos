// app/customers/page.tsx
'use client';

import { useEffect, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { Search, Users, Gift, Coins, Wallet } from 'lucide-react';
import { formatCurrency } from '@/lib/stock-calculations';
import { CustomerDrawer } from '@/components/customers/CustomerDrawer';

type Customer = {
    id: string;
    name: string;
    phone: string;
    loyaltyPoints: number;
    lifetimePoints: number;
};

type CustomersResponse = {
    customers: Customer[];
    summary: {
        totalCustomers: number;
        customersWithPoints: number;
        outstandingPoints: number;
        liability: number;
    };
};

async function fetchCustomers(q: string): Promise<CustomersResponse> {
    const res = await fetch(`/api/customers?q=${encodeURIComponent(q)}`);
    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error || body?.message || `Request failed (${res.status})`);
    }
    return res.json();
}

function StatCard({ icon: Icon, label, value, tone }: {
    icon: any; label: string; value: string; tone: string;
}) {
    return (
        <div className="bg-white border border-gray-200 rounded-lg p-4 flex items-center gap-3">
            <div className={`p-2 rounded-lg ${tone}`}><Icon className="w-5 h-5" /></div>
            <div>
                <div className="text-xs text-gray-500">{label}</div>
                <div className="text-lg font-bold text-gray-900">{value}</div>
            </div>
        </div>
    );
}

export default function CustomersPage() {
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const [q, setQ] = useState('');

    // debounce the search box so we don't hit the API on every keystroke
    useEffect(() => {
        const t = setTimeout(() => setQ(search.trim()), 300);
        return () => clearTimeout(t);
    }, [search]);

    const { data, isLoading, isFetching, error } = useQuery({
        queryKey: ['customers', q],
        queryFn: () => fetchCustomers(q),
        placeholderData: keepPreviousData,
    });

    const s = data?.summary;
    const customers = data?.customers ?? [];

    return (
        <div className="p-6 space-y-6 text-gray-700">
            <div>
                <h1 className="text-2xl font-bold text-gray-900">Customers</h1>
                <p className="text-sm text-gray-500">Loyalty customers and their points balances.</p>
            </div>

            {error ? (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 text-sm">
                    {(error as Error).message}
                </div>
            ) : (
                <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <StatCard icon={Users} label="Total customers" value={(s?.totalCustomers ?? 0).toLocaleString()} tone="bg-blue-50 text-blue-600" />
                        <StatCard icon={Gift} label="With points" value={(s?.customersWithPoints ?? 0).toLocaleString()} tone="bg-purple-50 text-purple-600" />
                        <StatCard icon={Coins} label="Outstanding points" value={(s?.outstandingPoints ?? 0).toLocaleString()} tone="bg-amber-50 text-amber-600" />
                        <StatCard icon={Wallet} label="Points liability" value={formatCurrency(s?.liability ?? 0)} tone="bg-green-50 text-green-600" />
                    </div>

                    <div className="relative max-w-sm">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Search by name or phone"
                            className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>

                    <div className={`bg-white border border-gray-200 rounded-lg overflow-x-auto transition-opacity ${isFetching ? 'opacity-70' : ''}`}>
                        <table className="w-full text-sm">
                            <thead className="bg-gray-50 text-gray-500 text-left">
                                <tr>
                                    <th className="px-4 py-3 font-medium">Name</th>
                                    <th className="px-4 py-3 font-medium">Phone</th>
                                    <th className="px-4 py-3 font-medium text-right">Points</th>
                                    <th className="px-4 py-3 font-medium text-right">Lifetime</th>
                                    <th className="px-4 py-3 font-medium text-right">Value</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {isLoading ? (
                                    <tr><td colSpan={5} className="px-4 py-10 text-center text-gray-400">Loading…</td></tr>
                                ) : customers.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-4 py-10 text-center text-gray-400">
                                            {q ? 'No customers match your search.' : 'No customers yet. They are added when a sale is made with a phone number.'}
                                        </td>
                                    </tr>
                                ) : customers.map(c => (
                                    <tr key={c.id} onClick={() => setSelectedId(c.id)} className="hover:bg-gray-50 cursor-pointer">
                                        <td className="px-4 py-3 font-medium text-gray-900">{c.name}</td>
                                        <td className="px-4 py-3">{c.phone}</td>
                                        <td className="px-4 py-3 text-right font-semibold text-purple-700">{c.loyaltyPoints.toLocaleString()}</td>
                                        <td className="px-4 py-3 text-right text-gray-500">{c.lifetimePoints.toLocaleString()}</td>
                                        <td className="px-4 py-3 text-right">
                                            {s && s.outstandingPoints > 0
                                                ? formatCurrency((c.loyaltyPoints * s.liability) / s.outstandingPoints)
                                                : formatCurrency(0)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {s && s.totalCustomers > customers.length && !q && (
                        <p className="text-xs text-gray-400">Showing top {customers.length} of {s.totalCustomers.toLocaleString()} customers by points. Use search to find others.</p>
                    )}
                </>
            )}
            {selectedId && <CustomerDrawer customerId={selectedId} onClose={() => setSelectedId(null)} />}
        </div>
    );
}