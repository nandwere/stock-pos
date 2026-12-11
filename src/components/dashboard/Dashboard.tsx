// app/(dashboard)/page.tsx - Main Dashboard with Real Data
'use client';
import {
  ShoppingCart,
  Package,
  DollarSign,
  TrendingUp,
  AlertTriangle,
  Users,
  Calendar,
  Loader2,
  Wallet,
  PiggyBank,
} from 'lucide-react';
import { formatCurrency } from '@/lib/stock-calculations';
import { useDashboardStats } from '@/lib/hooks/use-dashboard';
import { useRecentSales } from '@/lib/hooks/use-sales';
import { useLowStockProducts } from '@/lib/hooks/use-products';
import Link from 'next/link';
import { SalesChart } from './SalesChart';
import { useCurrentUser } from '@/lib/hooks/use-users';

// Shared change-indicator, extracted since it's now used by both the sales
// card and the new profit card instead of being duplicated inline.
function ChangeBadge({ value }: { value: number | undefined }) {
  if (value === undefined || value === 0) return null;
  return (
    <div className={`flex shrink-0 items-center gap-1 text-xs sm:text-sm font-medium ${value > 0 ? 'text-green-600' : 'text-red-600'}`}>
      <TrendingUp className={`w-4 h-4 ${value < 0 ? 'rotate-180' : ''}`} />
      {value > 0 ? '+' : ''}{value.toFixed(1)}%
    </div>
  );
}

export default function Dashboard() {
  const { data: me } = useCurrentUser();
  const can = (p: string) => !!me && (me.isSuperAdmin || me.permissions.includes(p));

  const { data: stats, isLoading: statsLoading } = useDashboardStats();
  const { data: recentSales = [], isLoading: salesLoading } = useRecentSales(5);
  const { data: lowStockItems = [], isLoading: stockLoading } = useLowStockProducts(4);

  if (statsLoading || !me) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-blue-600 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-600 mt-1">Welcome back! Here's what's happening today.</p>
      </div>

      {/* Stats Grid — 1 column on phones, 2 on tablets, 3 on wide screens (the sidebar eats width, so xl not md) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
        {/* Today's Sales */}
        <div className="@container min-w-0 bg-white p-4 sm:p-6 rounded-lg shadow border border-gray-200">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="p-3 bg-blue-100 rounded-lg">
              <DollarSign className="w-6 h-6 text-blue-600" />
            </div>
            <ChangeBadge value={stats?.salesChange} />
          </div>
          <div>
            <p className="text-sm text-gray-600 mb-1">Today's Sales</p>
            <p className="font-bold text-gray-900 tabular-nums [overflow-wrap:anywhere] [font-size:clamp(1.125rem,10cqw,1.5rem)] leading-tight">
              {formatCurrency(stats?.todaySales || 0)}
            </p>
            <p className="text-xs text-gray-500 mt-1">{stats?.salesCount || 0} transactions</p>
          </div>
        </div>

        {/* Today's Profit */}
        {
          can('dashboard.financials') &&
          <>
            <div className="@container min-w-0 bg-white p-4 sm:p-6 rounded-lg shadow border border-gray-200">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="p-3 bg-emerald-100 rounded-lg">
                  <Wallet className="w-6 h-6 text-emerald-600" />
                </div>
                <ChangeBadge value={stats?.profitChange} />
              </div>
              <div>
                <p className="text-sm text-gray-600 mb-1">Today's Profit</p>
                <p className="font-bold text-gray-900 tabular-nums [overflow-wrap:anywhere] [font-size:clamp(1.125rem,10cqw,1.5rem)] leading-tight">
                  {formatCurrency(stats?.todayProfit || 0)}
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  {stats?.todaySales
                    ? `${(((stats.todayProfit || 0) / stats.todaySales) * 100).toFixed(1)}% margin`
                    : 'no sales yet'}
                </p>
              </div>
            </div>

            {/* Inventory Value */}
            <div className="@container min-w-0 bg-white p-4 sm:p-6 rounded-lg shadow border border-gray-200">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="p-3 bg-purple-100 rounded-lg">
                  <Package className="w-6 h-6 text-purple-600" />
                </div>
              </div>
              <div>
                <p className="text-sm text-gray-600 mb-1">Inventory Value</p>
                <p className="font-bold text-gray-900 tabular-nums [overflow-wrap:anywhere] [font-size:clamp(1.125rem,10cqw,1.5rem)] leading-tight">
                  {formatCurrency(stats?.totalInventoryValue || 0)}
                </p>
                <p className="text-xs text-gray-500 mt-1">at cost price</p>
              </div>
            </div>

            {/* Stock Profit — potential profit if current inventory sold at current prices */}
            <div className="@container min-w-0 bg-white p-4 sm:p-6 rounded-lg shadow border border-gray-200">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="p-3 bg-teal-100 rounded-lg">
                  <PiggyBank className="w-6 h-6 text-teal-600" />
                </div>
              </div>
              <div>
                <p className="text-sm text-gray-600 mb-1">Stock Profit</p>
                <p className="font-bold text-gray-900 tabular-nums [overflow-wrap:anywhere] [font-size:clamp(1.125rem,10cqw,1.5rem)] leading-tight">
                  {formatCurrency(stats?.stockProfit || 0)}
                </p>
                <p className="text-xs text-gray-500 mt-1">if all stock sold at current prices</p>
              </div>
            </div>
            {/* Active Workers */}

            {
              can('users.view') &&
              <div className="@container min-w-0 bg-white p-4 sm:p-6 rounded-lg shadow border border-gray-200">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="p-3 bg-green-100 rounded-lg">
                    <Users className="w-6 h-6 text-green-600" />
                  </div>
                </div>
                <div>
                  <p className="text-sm text-gray-600 mb-1">Active Workers</p>
                  <p className="font-bold text-gray-900 tabular-nums [overflow-wrap:anywhere] [font-size:clamp(1.125rem,10cqw,1.5rem)] leading-tight">{stats?.activeWorkers || 0}</p>
                  <p className="text-xs text-gray-500 mt-1">on duty now</p>
                </div>
              </div>
            }
          </>
        }

        {/* Low Stock Alert */}
        {
          can('products.view') &&
          <div className="@container min-w-0 bg-white p-4 sm:p-6 rounded-lg shadow border border-gray-200">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="p-3 bg-orange-100 rounded-lg">
                <AlertTriangle className="w-6 h-6 text-orange-600" />
              </div>
            </div>
            <div>
              <p className="text-sm text-gray-600 mb-1">Low Stock Items</p>
              <p className="font-bold text-gray-900 tabular-nums [overflow-wrap:anywhere] [font-size:clamp(1.125rem,10cqw,1.5rem)] leading-tight">{stats?.lowStockItems || 0}</p>
              <p className="text-xs text-orange-600 mt-1 font-medium">
                {(stats?.lowStockItems || 0) > 0 ? 'Requires attention' : 'All good'}
              </p>
            </div>
          </div>
        }
      </div>


      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Recent Sales */}
        {can('sales.view') && <div className="lg:col-span-2"><RecentSales sales={recentSales} isLoading={salesLoading} /></div>}

        {/* Low Stock Items */}
        {can('products.view') && <div><LowStockAlert items={lowStockItems} isLoading={stockLoading} /></div>}

      </div>

      {/* Sales Chart */}
      {can('reports.view') && <SalesChart />}
    </div>
  );
}

// Recent Sales Component
function RecentSales({ sales, isLoading }: { sales: any[], isLoading: boolean }) {
  if (isLoading) {
    return (
      <div className="bg-white rounded-lg shadow border border-gray-200 p-12">
        <div className="flex items-center justify-center">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow border border-gray-200">
      <div className="p-6 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Recent Sales</h2>
          <a href="/sales" className="text-sm text-blue-600 hover:text-blue-700 font-medium">
            View all
          </a>
        </div>
      </div>

      {sales.length > 0 ? (
        <div className="divide-y divide-gray-200">
          {sales.map(sale => (
            <Link
              href={`/sales/${sale.id}`}
              key={sale.id}
              className="block p-4 hover:bg-gray-50"
            >
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-blue-100 rounded">
                      <ShoppingCart className="w-4 h-4 text-blue-600" />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">{sale.saleNumber || sale.id}</p>
                      <p className="text-sm text-gray-500">
                        {sale.itemCount || sale.items?.length || 0} items • {' '}
                        {new Date(sale.createdAt || sale.date).toLocaleTimeString('en-US', {
                          hour: '2-digit',
                          minute: '2-digit'
                        })} • {' '}
                        {sale.cashier?.name || sale.createdBy || 'Unknown'}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0 pl-2">
                  <p className="font-bold text-gray-900 whitespace-nowrap text-sm sm:text-base">
                    {formatCurrency(sale.totalAmount || sale.total || 0)}
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="p-12 text-center text-gray-500">
          <ShoppingCart className="w-12 h-12 mx-auto mb-3 text-gray-400" />
          <p>No sales today yet</p>
        </div>
      )}
    </div>
  );
}

// Low Stock Alert Component
function LowStockAlert({ items, isLoading }: { items: any[], isLoading: boolean }) {
  if (isLoading) {
    return (
      <div className="bg-white rounded-lg shadow border border-gray-200 p-12">
        <div className="flex items-center justify-center">
          <Loader2 className="w-8 h-8 text-orange-600 animate-spin" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow border border-gray-200">
      <div className="p-6 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Low Stock Alert</h2>
          <a href="/inventory" className="text-sm text-blue-600 hover:text-blue-700 font-medium">
            View all
          </a>
        </div>
      </div>

      {items.length > 0 ? (
        <div className="divide-y divide-gray-200">
          {items.map(item => {
            const stockPercentage = (Number(item.currentStock) / Number(item.reorderLevel)) * 100;

            return (
              <div key={item.id} className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <p className="font-medium text-gray-900">{item.name}</p>
                    <p className="text-sm text-gray-500 mt-0.5">{item.sku}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-orange-600">
                      {item.currentStock} {item.unit}
                    </p>
                    <p className="text-xs text-gray-500">Min: {item.reorderLevel}</p>
                  </div>
                </div>
                <div className="mt-2">
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full ${stockPercentage < 25
                        ? 'bg-red-500'
                        : stockPercentage < 50
                          ? 'bg-orange-500'
                          : 'bg-yellow-500'
                        }`}
                      style={{ width: `${Math.min(stockPercentage, 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-12 text-center text-gray-500">
          <Package className="w-12 h-12 mx-auto mb-3 text-gray-400" />
          <p>All stock levels are healthy</p>
        </div>
      )}
    </div>
  );
}