// src/lib/plans.ts
//
// Client-safe plan types and helpers. Plans themselves now live in the database
// (Plan table, edited by super admins at /plans). What stays in code is the
// list of FEATURES, because each one maps to a gate in the code.
// Server-side lookups are in plans.server.ts.

export type Feature =
  | 'sales'
  | 'inventory'
  | 'reports'
  | 'stock_adjustments'
  | 'shifts'
  | 'exports'
  | 'multi_user'
  | 'customer_credit' | 'loyalty' | 'returns' | 'audit_logs'
  | 'api_access';

// src/lib/plans.ts — MERGE into your existing file (it already holds FEATURES per your schema comment).
// Add the new keys below; keep whatever else is there. The /plans admin page should pick them up automatically
// if it renders checkboxes from FEATURES.

export const FEATURES = {
  sales: 'Point of Sale',
  inventory: 'Inventory Management',
  stock_adjustments: 'Stock Adjustments',
  returns: 'Returns Management',
  reports: 'Reports & Analytics',
  customer_credit: 'Customer Credit',
  loyalty: 'Loyalty Points',
  multi_user: 'Staff Management',
  shifts: 'Shift Management',
  exports: 'PDF / Excel Export',
  audit_logs: 'Audit Logs',
  api_access: 'API Access',
} as const;

export type FeatureKey = keyof typeof FEATURES;
export type LimitKey = 'products' | 'users' | 'stores';

// Pure helper, safe on client and server. Works with a Prisma Plan row.
export const planHasFeature = (plan: { features: string[] }, f: FeatureKey) => plan.features.includes(f);


export const FEATURE_KEYS = Object.keys(FEATURES) as FeatureKey[];
export const FEATURE_NAMES: Record<string, string> = Object.fromEntries(Object.entries(FEATURES).map(([key, label]) => [key, label]));

// Full class strings so Tailwind can see them. Plans store the palette key.
export const PLAN_COLORS: Record<string, string> = {
  gray: 'bg-gray-100 text-gray-700',
  blue: 'bg-blue-100 text-blue-800',
  purple: 'bg-purple-100 text-purple-800',
  amber: 'bg-amber-100 text-amber-800',
  green: 'bg-green-100 text-green-800',
  red: 'bg-red-100 text-red-800',
  pink: 'bg-pink-100 text-pink-800',
  teal: 'bg-teal-100 text-teal-800',
};
export const PLAN_COLOR_KEYS = Object.keys(PLAN_COLORS);
export const planColorClass = (color?: string | null) => PLAN_COLORS[color ?? ''] ?? PLAN_COLORS.gray;

/** Plan as sent to the client. null limit = unlimited. */
export interface PlanConfig {
  id: string;
  key: string;
  name: string;
  description: string;
  price: number;
  contactOnly: boolean;
  maxProducts: number | null;
  maxUsers: number | null;
  maxStores: number | null;
  features: Feature[];
  color: string;
  isPopular: boolean;
  isPublic: boolean;
  isActive: boolean;
  isDefault: boolean;
  sortOrder: number;
  trialDays?: number; // only on the admin list
  merchantCount?: number; // only on the admin list
}

export function formatPlanPrice(p: Pick<PlanConfig, 'price' | 'contactOnly'>, currency = 'KES'): string {
  if (p.contactOnly) return 'Contact us';
  return `${currency} ${p.price.toLocaleString('en-KE')}/mo`;
}

export const limitLabel = (n: number | null) => (n === null ? 'Unlimited' : n.toLocaleString('en-KE'));


export interface Plan {
  key: string;
  name: string;
  description: string;
  price: number;                 // KES / month
  contactOnly: boolean;
  limits: Record<LimitKey, number | null>;   // null = unlimited
  features: FeatureKey[];
  addons?: { extraUser?: number; extraStore?: number };  // KES / month each
  isPopular?: boolean;
  isDefault?: boolean;
  sortOrder: number;
}

const ALL = Object.keys(FEATURES) as FeatureKey[];

export const SEED_PLANS: Plan[] = [
  {
    key: 'FREE', name: 'Free', description: 'For individuals getting started', price: 0, contactOnly: false,
    limits: { products: 50, users: 1, stores: 1 },
    features: ['sales', 'inventory'], isDefault: true, sortOrder: 0
  },
  {
    key: 'STARTER', name: 'Starter', description: 'For small shops', price: 999, contactOnly: false,
    limits: { products: 500, users: 3, stores: 1 },
    features: ['sales', 'inventory', 'stock_adjustments', 'returns', 'reports', 'multi_user'],
    addons: { extraUser: 300 }, isPopular: true, sortOrder: 1
  },
  {
    key: 'GROWTH', name: 'Growth', description: 'For growing businesses', price: 2499, contactOnly: false,
    limits: { products: null, users: 10, stores: 3 },
    features: ['sales', 'inventory', 'stock_adjustments', 'returns', 'reports', 'multi_user',
      'customer_credit', 'loyalty', 'shifts', 'exports'],
    addons: { extraUser: 300, extraStore: 1000 }, sortOrder: 2
  },
  {
    key: 'ENTERPRISE', name: 'Enterprise', description: 'For large operations', price: 0, contactOnly: true,
    limits: { products: null, users: null, stores: null },
    features: ALL, sortOrder: 3
  },
];

export const getPlan = (key: string | null | undefined): Plan =>
  SEED_PLANS.find(p => p.key === key) ?? SEED_PLANS.find(p => p.isDefault)!;

/** Lowest-priced plan that unlocks a feature — used for "Upgrade to X" messages. */
export const cheapestPlanWith = (f: FeatureKey) =>
  [...SEED_PLANS].sort((a, b) => a.sortOrder - b.sortOrder).find(p => p.features.includes(f));
