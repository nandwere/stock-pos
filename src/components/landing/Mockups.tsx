// Illustrations built from plain markup, so they stay sharp and need no image files.
// The numbers are sample data, not real customers.

const Dot = ({ c }: { c: string }) => <span className={`w-2.5 h-2.5 rounded-full ${c}`} />;

function Frame({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl bg-white shadow-2xl shadow-slate-900/20 ring-1 ring-slate-900/10 overflow-hidden ${className}`} aria-hidden="true">
      <div className="flex items-center gap-1.5 px-4 py-2.5 bg-slate-100 border-b border-slate-200">
        <Dot c="bg-red-400" /><Dot c="bg-amber-400" /><Dot c="bg-green-400" />
        <span className="ml-3 text-xs font-medium text-slate-600">{title}</span>
      </div>
      {children}
    </div>
  );
}

const PRODUCTS = [
  ['Maize flour 2kg', '190'], ['Cooking oil 1L', '320'], ['Sugar 1kg', '180'],
  ['Bread', '65'], ['Milk 500ml', '60'], ['Soap bar', '85'],
];
const CART = [['Maize flour 2kg', 2, '380'], ['Cooking oil 1L', 1, '320'], ['Sugar 1kg', 1, '180'], ['Bread', 3, '195']];

export function PosMock({ className = '' }: { className?: string }) {
  return (
    <Frame title="Point of Sale" className={className}>
      <div className="grid grid-cols-1 sm:grid-cols-5 text-slate-900">
        <div className="sm:col-span-3 p-4 bg-slate-50">
          <div className="h-9 rounded-lg bg-white border border-slate-300 px-3 flex items-center text-xs text-slate-500 mb-3">Search products or scan a barcode…</div>
          <div className="grid grid-cols-2 gap-2.5">
            {PRODUCTS.map(([n, p], i) => (
              <div key={n} className={`rounded-lg bg-white border border-slate-200 p-3 ${i >= 4 ? 'hidden sm:block' : ''}`}>
                <div className="h-8 rounded bg-blue-50 mb-2" />
                <p className="text-xs font-semibold leading-tight">{n}</p>
                <p className="text-xs text-blue-700 font-bold mt-0.5">KES {p}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="sm:col-span-2 p-4 flex flex-col border-t sm:border-t-0 sm:border-l border-slate-200">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-600 mb-2">Current sale</p>
          <ul className="space-y-2 flex-1">
            {CART.map(([n, q, t]) => (
              <li key={n as string} className="flex justify-between text-xs">
                <span className="font-medium">{n} <span className="text-slate-500">× {q}</span></span>
                <span className="font-semibold">{t}</span>
              </li>
            ))}
          </ul>
          <div className="border-t border-slate-200 mt-3 pt-3 flex justify-between text-sm font-bold"><span>Total</span><span>KES 1,075</span></div>
          <div className="mt-3 grid grid-cols-3 gap-1.5 text-[10px] font-semibold text-center">
            <span className="rounded bg-slate-100 py-1.5">Cash</span><span className="rounded bg-blue-600 text-white py-1.5">Mobile</span><span className="rounded bg-slate-100 py-1.5">Credit</span>
          </div>
          <div className="mt-2 rounded-lg bg-green-600 text-white text-center text-sm font-bold py-2.5">Charge KES 1,075</div>
        </div>
      </div>
    </Frame>
  );
}

const STOCK = [
  ['Maize flour 2kg', 48, 'ok'], ['Cooking oil 1L', 22, 'ok'], ['Sugar 1kg', 4, 'low'], ['Bread', 0, 'out'], ['Milk 500ml', 31, 'ok'],
] as const;
const chip = { ok: 'bg-green-100 text-green-800', low: 'bg-amber-100 text-amber-800', out: 'bg-red-100 text-red-800' };
const label = { ok: 'In stock', low: 'Running low', out: 'Out of stock' };
const bar = { ok: 'bg-green-500', low: 'bg-amber-500', out: 'bg-red-500' };

export function StockMock({ className = '' }: { className?: string }) {
  return (
    <Frame title="Inventory" className={className}>
      <div className="p-4 text-slate-900">
        <div className="mb-3 flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-medium text-amber-900">
          <span className="w-2 h-2 rounded-full bg-amber-500" /> 1 product out of stock · 1 running low
        </div>
        <table className="w-full text-xs">
          <thead><tr className="text-left text-slate-600"><th className="py-2 font-semibold">Product</th><th className="py-2 font-semibold">Stock</th><th className="py-2 font-semibold text-right">Status</th></tr></thead>
          <tbody>
            {STOCK.map(([n, q, s]) => (
              <tr key={n} className="border-t border-slate-100">
                <td className="py-2.5 font-medium">{n}</td>
                <td className="py-2.5">
                  <div className="flex items-center gap-2"><span className="w-7 font-semibold">{q}</span>
                    <span className="h-1.5 w-20 rounded-full bg-slate-100 overflow-hidden"><span className={`block h-full ${bar[s]}`} style={{ width: `${Math.min(100, (q / 50) * 100)}%` }} /></span></div>
                </td>
                <td className="py-2.5 text-right"><span className={`rounded-full px-2 py-0.5 font-semibold whitespace-nowrap ${chip[s]}`}>{label[s]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Frame>
  );
}

const DAYS = [['Mon', 52], ['Tue', 64], ['Wed', 48], ['Thu', 71], ['Fri', 90], ['Sat', 100], ['Sun', 58]] as const;

export function ReportMock({ className = '' }: { className?: string }) {
  return (
    <Frame title="Reports" className={className}>
      <div className="p-4 text-slate-900">
        <div className="grid grid-cols-3 gap-2.5 mb-4">
          {[['Sales', 'KES 182,400'], ['Cash collected', 'KES 151,900'], ['Items sold', '1,284']].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-600">{k}</p>
              <p className="text-sm font-bold mt-0.5">{v}</p>
            </div>
          ))}
        </div>
        <div className="flex items-end gap-2 h-28 px-1">
          {DAYS.map(([d, h]) => (
            <div key={d} className="flex-1 flex flex-col items-center justify-end gap-1 h-full">
              <span className="w-full rounded-t bg-linear-to-t from-blue-600 to-indigo-500" style={{ height: `${h}%` }} />
              <span className="text-[10px] text-slate-600">{d}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-semibold">
          <span className="rounded-full bg-blue-100 text-blue-900 px-2.5 py-1">Cash 58%</span>
          <span className="rounded-full bg-green-100 text-green-900 px-2.5 py-1">Mobile money 34%</span>
          <span className="rounded-full bg-amber-100 text-amber-900 px-2.5 py-1">Credit 8%</span>
        </div>
      </div>
    </Frame>
  );
}

export function PhoneMock({ className = '' }: { className?: string }) {
  return (
    <div className={`mx-auto w-64 rounded-[2.25rem] bg-slate-900 p-2.5 shadow-2xl shadow-slate-900/30 ${className}`} aria-hidden="true">
      <div className="rounded-[1.75rem] bg-white overflow-hidden text-slate-900">
        <div className="bg-linear-to-r from-blue-600 to-indigo-600 text-white px-4 pt-6 pb-4">
          <p className="text-sm font-bold">Mama Njeri Shop</p>
          <p className="text-[11px] text-blue-100">Fresh stock daily · Nairobi</p>
        </div>
        <div className="grid grid-cols-2 gap-2.5 p-3 bg-slate-50">
          {PRODUCTS.slice(0, 4).map(([n, p]) => (
            <div key={n} className="rounded-lg bg-white border border-slate-200 p-2">
              <div className="h-14 rounded bg-blue-50 mb-1.5" />
              <p className="text-[11px] font-semibold leading-tight">{n}</p>
              <p className="text-[11px] text-blue-700 font-bold">KES {p}</p>
              <span className="mt-1.5 block rounded bg-blue-600 text-white text-center text-[10px] font-semibold py-1">Add</span>
            </div>
          ))}
        </div>
        <div className="px-3 py-2.5 bg-white border-t border-slate-200 flex items-center justify-between">
          <span className="text-[11px] font-semibold">3 items · KES 570</span>
          <span className="rounded-full bg-green-600 text-white text-[11px] font-bold px-3 py-1.5">Checkout</span>
        </div>
      </div>
    </div>
  );
}
