'use client';

import { useEffect, useState } from 'react';
import { Loader2, Save, Send } from 'lucide-react';

const FIELDS = [
    { key: 'email', label: 'Support email', placeholder: 'support@example.com', hint: 'Shown on the support page. New support requests are sent here' },
    { key: 'phone', label: 'Support phone', placeholder: '+254 700 000000', hint: 'If empty, the payment number is shown' },
    { key: 'whatsapp', label: 'WhatsApp', placeholder: '254712345678', hint: 'With country code' },
    { key: 'hours', label: 'Support hours', placeholder: 'Mon–Fri, 8am–6pm', hint: '' },
] as const;

type Values = Record<(typeof FIELDS)[number]['key'], string>;

async function call(init?: RequestInit) {
    const res = await fetch('/api/settings/support', init);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? 'Request failed');
    return data;
}

export function SupportContactsSettings() {
    const [values, setValues] = useState<Values | null>(null);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

    useEffect(() => {
        call().then(setValues).catch(e => setMessage({ ok: false, text: e.message }));
    }, []);

    async function run(init: RequestInit, done: (data: { sentTo?: string }) => string) {
        setBusy(true);
        setMessage(null);
        try {
            setMessage({ ok: true, text: done(await call(init)) });
        } catch (e) {
            setMessage({ ok: false, text: (e as Error).message });
        } finally {
            setBusy(false);
        }
    }

    const status = message && <p className={`text-sm ${message.ok ? 'text-green-600' : 'text-red-600'}`}>{message.text}</p>;
    if (!values) return status || <div className="flex justify-center py-10"><Loader2 className="w-8 h-8 text-blue-600 animate-spin" /></div>;

    return (
        <div className="space-y-5">
            <div>
                <h2 className="text-lg font-semibold text-gray-900">Support Contacts</h2>
                <p className="text-sm text-gray-500 mt-0.5">Platform-wide. Shown to every business on the support page.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {FIELDS.map(f => (
                    <label key={f.key} className="block">
                        <span className="block text-sm font-medium text-gray-700 mb-1.5">{f.label}</span>
                        <input value={values[f.key]} placeholder={f.placeholder} maxLength={120}
                            onChange={e => setValues({ ...values, [f.key]: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                        {f.hint && <span className="block text-xs text-gray-500 mt-1">{f.hint}</span>}
                    </label>
                ))}
            </div>
            {status}
            <div className="pt-5 border-t border-gray-200 flex flex-wrap justify-end gap-3">
                <button type="button" disabled={busy}
                    onClick={() => run({ method: 'POST' }, d => `Test email sent to ${d.sentTo}`)}
                    className="px-4 py-2.5 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 flex items-center gap-2 disabled:opacity-50">
                    <Send className="w-4 h-4" /> Send test email
                </button>
                <button type="button" disabled={busy}
                    onClick={() => run({ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) }, () => 'Saved successfully')}
                    className="px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 flex items-center gap-2 disabled:bg-gray-400">
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save Changes
                </button>
            </div>
        </div>
    );
}
