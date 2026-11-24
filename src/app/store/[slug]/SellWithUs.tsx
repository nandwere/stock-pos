'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, Package, Send, Store, X } from 'lucide-react';
import { SELL_LIMITS, validateInquiry, type SellWithUsConfig } from '@/lib/sell-with-us';

const field =
  'w-full px-3.5 py-2.5 text-base text-gray-900 placeholder-gray-500 bg-white border border-gray-400 rounded-lg ' +
  'focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600';

const EMPTY = { name: '', phone: '', email: '', businessName: '', location: '', offering: '', quantity: '', priceNote: '', message: '', consent: false, website: '' };

export function SellWithUs({ slug, storeName, config }: { slug: string; storeName: string; config: SellWithUsConfig }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(EMPTY);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [ref, setRef] = useState<string | null>(null);
  const firstField = useRef<HTMLInputElement>(null);

  const set = (k: keyof typeof EMPTY, v: string | boolean) => { setError(''); setF((p) => ({ ...p, [k]: v })); };

  // Close on Escape, lock page scroll while the form is open, focus the first field
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    firstField.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open]);

  function close() {
    setOpen(false);
    if (ref) { setRef(null); setF(EMPTY); } // a finished application starts fresh next time
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const problem = validateInquiry({ ...f, email: f.email.trim().toLowerCase() });
    if (problem) return setError(problem);
    setLoading(true);
    try {
      const res = await fetch(`/api/storefront/${slug}/seller-inquiries`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setError(d.error ?? 'We could not send your application. Please try again.');
      setRef(d.ref);
    } catch {
      setError('Something went wrong. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section id="sell" className="bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-700 text-white scroll-mt-20">
      <div className="max-w-5xl mx-auto px-4 py-14 grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-8 items-center">
        <div>
          <h2 className="text-3xl font-bold">{config.title}</h2>
          <p className="mt-3 text-lg text-emerald-50 leading-relaxed">{config.text}</p>
        </div>

        <div className={`grid gap-4 ${config.suppliers && config.merchants ? 'sm:grid-cols-2' : ''}`}>
          {config.suppliers && (
            <div className="rounded-2xl bg-white text-gray-900 p-5 shadow-lg flex flex-col">
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700"><Package className="w-6 h-6" /></span>
              <h3 className="mt-4 font-bold text-lg">Supply us products</h3>
              <p className="mt-1 text-gray-700 text-sm leading-relaxed flex-1">Farmer, producer or wholesaler? Tell {storeName} what you have and how much.</p>
              <button onClick={() => setOpen(true)} className="mt-4 rounded-lg bg-emerald-600 text-white font-semibold py-2.5 hover:bg-emerald-700">
                Apply to supply
              </button>
            </div>
          )}
          {config.merchants && (
            <div className="rounded-2xl bg-white text-gray-900 p-5 shadow-lg flex flex-col">
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700"><Store className="w-6 h-6" /></span>
              <h3 className="mt-4 font-bold text-lg">Open your own shop</h3>
              <p className="mt-1 text-gray-700 text-sm leading-relaxed flex-1">Sell online with a shop of your own, set up in minutes with Stock POS.</p>
              <a href={`/signup?ref=${encodeURIComponent(slug)}`} className="mt-4 rounded-lg border-2 border-emerald-600 text-emerald-700 font-semibold py-2.5 text-center hover:bg-emerald-50">
                Create your shop
              </a>
            </div>
          )}
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="sell-title">
          <div className="absolute inset-0 bg-black/50" onClick={close} />
          <div className="relative bg-white text-gray-900 w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl shadow-2xl">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-5 py-4 flex items-center justify-between">
              <h3 id="sell-title" className="text-xl font-bold">Apply to supply {storeName}</h3>
              <button onClick={close} aria-label="Close" className="p-1.5 text-gray-600 hover:text-gray-900"><X className="w-6 h-6" /></button>
            </div>

            {ref ? (
              <div className="text-center px-6 py-10">
                <span className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 mb-4"><CheckCircle2 className="w-9 h-9" /></span>
                <h4 className="text-2xl font-bold">Application sent</h4>
                <p className="text-gray-800 mt-2">Thank you. {storeName} will contact you on <strong>{f.phone}</strong> if there is a match.</p>
                <p className="mt-4 inline-block rounded-lg bg-gray-100 px-4 py-2">Your reference: <strong className="font-mono">{ref}</strong></p>
                <button onClick={close} className="mt-6 block mx-auto rounded-lg bg-emerald-600 text-white font-semibold px-8 py-2.5 hover:bg-emerald-700">Done</button>
              </div>
            ) : (
              <form onSubmit={submit} className="px-5 py-5 space-y-4" noValidate>
                {error && <div role="alert" className="bg-red-50 border border-red-300 text-red-800 px-4 py-3 rounded-lg text-sm font-medium">{error}</div>}

                <div className="grid sm:grid-cols-2 gap-4">
                  <L text="Your name" required><input ref={firstField} className={field} value={f.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" maxLength={SELL_LIMITS.name} placeholder="Full name" /></L>
                  <L text="Phone (WhatsApp is fine)" required><input className={field} value={f.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="tel" inputMode="tel" placeholder="0712 345 678" /></L>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <L text="Email" optional><input type="email" className={field} value={f.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" placeholder="you@example.com" /></L>
                  <L text="Business or farm name" optional><input className={field} value={f.businessName} onChange={(e) => set('businessName', e.target.value)} maxLength={SELL_LIMITS.businessName} placeholder="e.g. Kamau Fresh Produce" /></L>
                </div>
                <L text="Where are you based?" required><input className={field} value={f.location} onChange={(e) => set('location', e.target.value)} maxLength={SELL_LIMITS.location} placeholder="Town or area" /></L>
                <L text="What would you like to sell?" required hint="List your products. Include the variety or grade if it matters.">
                  <textarea className={`${field} min-h-24`} value={f.offering} onChange={(e) => set('offering', e.target.value)} maxLength={SELL_LIMITS.offering} placeholder="e.g. Maize (dry, 90kg bags), beans, green grams" />
                </L>
                <div className="grid sm:grid-cols-2 gap-4">
                  <L text="How much, and how often?" optional><input className={field} value={f.quantity} onChange={(e) => set('quantity', e.target.value)} maxLength={SELL_LIMITS.quantity} placeholder="e.g. 50 bags a month" /></L>
                  <L text="Your asking price" optional><input className={field} value={f.priceNote} onChange={(e) => set('priceNote', e.target.value)} maxLength={SELL_LIMITS.priceNote} placeholder="e.g. KES 3,800 per bag" /></L>
                </div>
                <L text="Anything else we should know?" optional>
                  <textarea className={`${field} min-h-20`} value={f.message} onChange={(e) => set('message', e.target.value)} maxLength={SELL_LIMITS.message} />
                </L>

                {/* Honeypot: hidden from people, filled in by bots */}
                <input tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" value={f.website} onChange={(e) => set('website', e.target.value)}
                  style={{ position: 'absolute', left: '-9999px', height: 0, width: 0, opacity: 0 }} />

                <label className="flex items-start gap-3 text-sm text-gray-800 cursor-pointer">
                  <input type="checkbox" className="mt-0.5 w-5 h-5 accent-emerald-600" checked={f.consent} onChange={(e) => set('consent', e.target.checked)} />
                  <span>I agree that {storeName} may contact me about this application using the details above.</span>
                </label>

                <button type="submit" disabled={loading}
                  className="w-full rounded-lg bg-emerald-600 text-white font-semibold py-3 hover:bg-emerald-700 disabled:opacity-60 flex items-center justify-center gap-2">
                  {loading ? <><Loader2 className="w-5 h-5 animate-spin" /> Sending…</> : <>Send application <Send className="w-4 h-4" /></>}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function L({ text, hint, required, optional, children }: { text: string; hint?: string; required?: boolean; optional?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-semibold text-gray-900 mb-1">
        {text}{required && <span className="text-red-600" aria-hidden="true"> *</span>}{optional && <span className="ml-1.5 text-xs font-normal text-gray-600">(optional)</span>}
      </span>
      {children}
      {hint && <span className="block text-xs text-gray-700 mt-1">{hint}</span>}
    </label>
  );
}
