'use client';
// src/components/PricingCards.tsx — renders Plan rows straight from your DB (e.g. via /api/plans or a server component).
import { FEATURES, FeatureKey } from '@/lib/plans';

export interface PlanRow {
  key: string; name: string; description: string;isActive: boolean; price: number; contactOnly: boolean;
  maxProducts: number | null; maxUsers: number | null; maxStores: number | null; features: string[];
  isPopular: boolean; sortOrder: number; trialDays?: number;
}

const fmt = (n: number) => n.toLocaleString('en-KE');
const lim = (n: number | null, one: string, many: string) =>
  n === null ? `Unlimited ${many}` : `${fmt(n)} ${n === 1 ? one : many}`;

interface Props {
  plans: PlanRow[];
  currentKey?: string;
  onSelect: (plan: PlanRow) => void; // contactOnly: open your contact flow
}

export default function PricingCards({ plans, currentKey, onSelect }: Props) {
  const sorted = [...plans].sort((a, b) => a.sortOrder - b.sortOrder);
  const featureKeys = Object.keys(FEATURES) as FeatureKey[];

  return (
    <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
      {sorted.map(plan => {
        const current = plan.key === currentKey;
        return (
          <div key={plan.key}
            className={`relative flex flex-col rounded-xl border bg-white p-6 ${plan.isPopular ? 'border-2 border-blue-500 shadow-md' : 'border-gray-200'}`}>
            {plan.isPopular && (
              <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-md border border-blue-500 bg-blue-50 px-2 py-0.5 text-xs text-blue-700">
                Recommended
              </span>
            )}

            <h3 className="text-center text-xl font-semibold">{plan.name}</h3>
            <p className="mt-1 text-center text-sm text-gray-500">{plan.description}</p>

            <div className="my-4 text-center">
              {plan.contactOnly ? (
                <span className="text-2xl font-bold">Custom</span>
              ) : plan.price === 0 ? (
                <span className="text-4xl font-bold">Free</span>
              ) : (
                <>
                  <span className="text-sm text-gray-500">KES </span>
                  <span className="text-4xl font-bold">{fmt(plan.price)}</span>
                  <span className="text-sm text-gray-500">/month</span>
                </>
              )}
            </div>

            <ul className="space-y-1.5 text-sm text-gray-700">
              <li>{lim(plan.maxUsers, 'user', 'users')}</li>
              <li>{lim(plan.maxStores, 'store', 'stores')}</li>
              <li>{lim(plan.maxProducts, 'product', 'products')}</li>
            </ul>

            <ul className="mt-3 flex-1 space-y-1.5 border-t pt-3 text-sm">
              {featureKeys.map(f => {
                const has = plan.features.includes(f);
                return (
                  <li key={f} className={`flex items-center gap-2 ${has ? 'text-gray-800' : 'text-gray-400'}`}>
                    <span aria-hidden className={has ? 'text-green-600' : 'text-gray-300'}>{has ? '✓' : '✗'}</span>
                    <span>{FEATURES[f]}</span>
                    <span className="sr-only">{has ? 'included' : 'not included'}</span>
                  </li>
                );
              })}
            </ul>

            <button type="button" disabled={current} onClick={() => onSelect(plan)}
              className={`mt-4 rounded-lg px-4 py-2.5 font-medium transition ${current ? 'cursor-default bg-gray-100 text-gray-500'
                : plan.isPopular ? 'bg-green-600 text-white hover:bg-green-700'
                  : 'border border-gray-300 hover:bg-gray-50'}`}>
              {current ? 'Current plan' : plan.contactOnly ? 'Contact sales' : `Choose ${plan.name}`}
            </button>
          </div>
        );
      })}
    </div>
  );
}