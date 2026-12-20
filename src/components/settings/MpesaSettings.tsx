'use client';

// Settings card: the business's own Daraja credentials, so customer STK Push payments (POS, credit repayments, online
// orders) are paid into ITS paybill / till. Secrets are write-only: leave a box blank to keep what is saved.
import { useEffect, useState } from 'react';
import { Loader2, Smartphone } from 'lucide-react';

type Cfg = {
  configured: boolean; enabled: boolean; environment: 'sandbox' | 'production'; shortcode: string;
  transactionType: 'CustomerPayBillOnline' | 'CustomerBuyGoodsOnline'; partyB: string;
  hasConsumerKey: boolean; hasConsumerSecret: boolean; hasPasskey: boolean;
  server: { callbackConfigured: boolean; secretKeyConfigured: boolean; callbackUrl: string | null };
};

const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

export function MpesaSettings() {
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [f, setF] = useState({ enabled: false, environment: 'sandbox', shortcode: '', transactionType: 'CustomerPayBillOnline', partyB: '', consumerKey: '', consumerSecret: '', passkey: '' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/merchants/mpesa').then(async r => {
      if (!r.ok) return;
      const c: Cfg = await r.json();
      setCfg(c);
      setF(p => ({ ...p, enabled: c.enabled, environment: c.environment, shortcode: c.shortcode, transactionType: c.transactionType, partyB: c.partyB }));
    }).catch(() => {});
  }, []);

  if (!cfg) return null; // not allowed to edit settings, or still loading

  const set = (k: keyof typeof f, v: string | boolean) => setF(p => ({ ...p, [k]: v }));
  const saved = (has: boolean) => (has ? 'Saved. Leave blank to keep' : '');

  async function save() {
    setSaving(true); setMsg(null);
    try {
      const res = await fetch('/api/merchants/mpesa', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error ?? 'Could not save');
      setMsg({ ok: true, text: 'M-Pesa settings saved.' });
      setCfg(c => c && { ...c, configured: true, enabled: f.enabled, hasConsumerKey: true, hasConsumerSecret: true, hasPasskey: true });
      setF(p => ({ ...p, consumerKey: '', consumerSecret: '', passkey: '' }));
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    } finally { setSaving(false); }
  }

  return (
    <div className="mt-6 rounded-xl border border-gray-200 bg-white p-5 sm:p-6 text-gray-700">
      <div className="flex items-center gap-2 mb-1"><Smartphone className="w-5 h-5 text-green-600" /><h3 className="text-base font-semibold text-gray-900">M-Pesa STK Push</h3></div>
      <p className="text-sm text-gray-500 mb-4">
        Lets cashiers and online customers pay by a prompt on their phone. The money goes straight to your paybill or till. Get the keys from
        developer.safaricom.co.ke (Daraja, Lipa na M-Pesa Online).
      </p>

      {!cfg.server.callbackConfigured && (
        <p className="mb-4 rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
          The server is not ready for STK Push yet (APP_BASE_URL / MPESA_CALLBACK_SECRET). Ask whoever runs the server to finish the setup.
        </p>
      )}
      {!cfg.server.secretKeyConfigured && (
        <p className="mb-4 rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">MPESA_SECRET_KEY is not set on the server, so credentials cannot be saved yet.</p>
      )}

      <label className="flex items-center gap-2 mb-4 text-sm font-medium">
        <input type="checkbox" checked={f.enabled} onChange={e => set('enabled', e.target.checked)} /> Turn on STK Push for this business
      </label>

      <div className="grid sm:grid-cols-2 gap-4">
        <label className="text-sm">Environment
          <select className={input} value={f.environment} onChange={e => set('environment', e.target.value)}>
            <option value="sandbox">Sandbox (testing, no real money)</option>
            <option value="production">Production (live)</option>
          </select>
        </label>
        <label className="text-sm">Pay to
          <select className={input} value={f.transactionType} onChange={e => set('transactionType', e.target.value)}>
            <option value="CustomerPayBillOnline">Paybill</option>
            <option value="CustomerBuyGoodsOnline">Till number (Buy Goods)</option>
          </select>
        </label>
        <label className="text-sm">{f.transactionType === 'CustomerBuyGoodsOnline' ? 'Store / head office number (shortcode)' : 'Paybill number (shortcode)'}
          <input className={input} inputMode="numeric" value={f.shortcode} onChange={e => set('shortcode', e.target.value)} placeholder="e.g. 174379" />
        </label>
        {f.transactionType === 'CustomerBuyGoodsOnline' && (
          <label className="text-sm">Till number (receives the money)
            <input className={input} inputMode="numeric" value={f.partyB} onChange={e => set('partyB', e.target.value)} placeholder="e.g. 5123456" />
          </label>
        )}
        <label className="text-sm">Consumer key
          <input className={input} autoComplete="off" value={f.consumerKey} onChange={e => set('consumerKey', e.target.value)} placeholder={saved(cfg.hasConsumerKey)} />
        </label>
        <label className="text-sm">Consumer secret
          <input className={input} type="password" autoComplete="new-password" value={f.consumerSecret} onChange={e => set('consumerSecret', e.target.value)} placeholder={saved(cfg.hasConsumerSecret)} />
        </label>
        <label className="text-sm sm:col-span-2">Passkey
          <input className={input} type="password" autoComplete="new-password" value={f.passkey} onChange={e => set('passkey', e.target.value)} placeholder={saved(cfg.hasPasskey)} />
        </label>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <button type="button" onClick={save} disabled={saving} className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-semibold hover:bg-green-700 disabled:bg-gray-300 flex items-center gap-2">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />} Save M-Pesa settings
        </button>
        {msg && <span className={`text-sm ${msg.ok ? 'text-green-700' : 'text-red-600'}`}>{msg.text}</span>}
      </div>
    </div>
  );
}
