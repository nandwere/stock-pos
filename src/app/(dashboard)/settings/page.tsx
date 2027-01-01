'use client';

import { useEffect, useRef, useState } from 'react';
import { MpesaSettings } from '@/components/settings/MpesaSettings';
import { SupportContactsSettings } from '@/components/settings/SupportContactsSettings';
import { useQueryClient } from '@tanstack/react-query';
import { parseImageUrl } from '@/lib/image-url';
import {
    Building2, DollarSign, Bell, Users, Shield,
    Printer, Database, Palette, Save, Upload,
    RefreshCw, UserCheck, UserX, Pencil, Loader2,
    CheckCircle,
    ListChecks,
    KeyRound,
    Trash2,
    Plus,
    ArrowUp,
    ArrowDown,
    Store,
    LifeBuoy,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useCurrentUser, useMerchantsUsers, useToggleUserStatus } from '@/lib/hooks/use-users';
import { User } from '@/types';
import { DEFAULTS, MerchantSettings, useSaveSettings, useSettings } from '@/lib/hooks/use-settings';
import {
    useRoles, useCreateRole, useUpdateRole, useDeleteRole, useCatalog, useSaveCatalog,
    RoleDraft, CatalogGroup, CatalogPermission
} from '@/lib/hooks/use-permissions';
import { DEFAULT_ROLE_KEYS } from '@/lib/permissions';
import { CurrentUser } from '@/lib/auth';
import {
    FontSize, ThemeMode, getFontSize, getTheme, setFontSize, setTheme as saveTheme,
    DEFAULT_PRIMARY, PRIMARY_PRESETS, contrastWithWhite, getPrimary, normalizeHex, setPrimary,
} from '@/lib/theme';

// ── Tabs config ───────────────────────────────────────────────────────────────
const TABS = [
    { id: 'business', label: 'Business Info', icon: Building2 },
    { id: 'currency', label: 'Currency & Tax', icon: DollarSign },
    { id: 'pos', label: 'POS Settings', icon: Printer },
    { id: 'payment', label: 'Payment Requests', icon: RefreshCw },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'store', label: 'Online Store', icon: Store },
    { id: 'support', label: 'Support Contacts', icon: LifeBuoy },
    { id: 'users', label: 'User Management', icon: Users },
    { id: 'roles', label: 'Roles & Permissions', icon: KeyRound },
    { id: 'security', label: 'Security', icon: Shield },
    { id: 'catalog', label: 'Permission Catalog', icon: ListChecks },
    { id: 'backup', label: 'Backup & Data', icon: Database },
    { id: 'appearance', label: 'Appearance', icon: Palette },
];

// Tabs that manage their own save flow
const NO_SAVE_TABS = ['users', 'roles', 'catalog', 'appearance', 'support'];


export default function SettingsPage() {
    // useSearchParams needs a Suspense boundary in the Next.js App Router
    return (
        <Suspense fallback={<div className="flex justify-center h-64 items-center"><Loader2 className="w-10 h-10 text-blue-600 animate-spin" /></div>}>
            <SettingsContent />
        </Suspense>
    );
}

// ── Page ──────────────────────────────────────────────────────────────────────
function SettingsContent() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [form, setForm] = useState<MerchantSettings>(DEFAULTS);
    const [saved, setSaved] = useState(false);
    const { data: me } = useCurrentUser();
    const can = (p: string) => !!me && (me.isSuperAdmin || me.permissions.includes(p));

    const { data, isLoading, error } = useSettings({ enabled: can('settings.edit') });
    const saveMutation = useSaveSettings();

    const isAdmin = data?.isSuperAdmin === true;
    const visibleTabs = TABS.filter(t => (t.id !== 'catalog' || isAdmin) && (t.id !== 'support' || me?.isSuperAdmin));
    const requested = searchParams.get('tab');
    const activeTab = visibleTabs.some(t => t.id === requested) ? requested! : 'business';

    function setActiveTab(id: string) {
        const params = new URLSearchParams(searchParams.toString());
        params.set('tab', id);
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }

    useEffect(() => {
        if (data) setForm({ ...DEFAULTS, ...data });
    }, [data]);

    function set<K extends keyof MerchantSettings>(key: K, value: string) {
        setForm(f => ({ ...f, [key]: value }));
    }

    async function handleSave() {
        try {
            await saveMutation.mutateAsync(form);
            setSaved(true);
            setTimeout(() => setSaved(false), 3000);
        } catch {
            // error shown via saveMutation.error
        }
    }

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-64">
                <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
            </div>
        );
    }

    if (error) {
        return (
            <div className="p-6">
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                    Failed to load settings: {(error as Error).message}
                </div>
            </div>
        );
    }

    return (
        <div className="p-3 sm:p-6 max-w-8xl mx-auto">
            <div className="mb-6">
                <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
                <p className="text-gray-600 mt-1">Manage your system configuration</p>
            </div>

            <div className="flex flex-col md:flex-row gap-4 md:gap-6">
                {/* Tabs: a scrollable strip on phones, a sidebar from md up */}
                <div className="w-full md:w-64 md:flex-shrink-0">
                    <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto md:overflow-hidden flex md:block">
                        {visibleTabs.map(tab => {
                            const Icon = tab.icon;
                            return (
                                <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                                    className={`md:w-full shrink-0 whitespace-nowrap flex items-center gap-3 px-4 py-3 text-left transition-colors border-b-4 md:border-b-0 md:border-l-4 ${activeTab === tab.id
                                        ? 'bg-blue-50 text-blue-700 border-blue-700'
                                        : 'text-gray-700 hover:bg-gray-50 border-transparent'
                                        }`}>
                                    <Icon className="w-5 h-5" />
                                    <span className="font-medium text-sm">{tab.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Content panel */}
                <div className="flex-1 min-w-0">
                    <div className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6">
                        {saveMutation.isError && (
                            <div className="mb-5 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                                {(saveMutation.error as Error).message}
                            </div>
                        )}

                        {activeTab === 'business' && <BusinessInfoTab form={form} set={set} />}
                        {activeTab === 'currency' && <CurrencyTaxTab form={form} set={set} />}
                        {activeTab === 'pos' && <POSTab form={form} set={set} />}
                        {activeTab === 'notifications' && <NotificationsTab form={form} set={set} />}
                        {activeTab === 'store' && <OnlineStoreTab form={form} set={set} />}
                        {activeTab === 'support' && <SupportContactsSettings />}
                        {activeTab === 'users' && <UserManagementTab />}
                        {activeTab === 'security' && <SecurityTab form={form} set={set} />}
                        {activeTab === 'catalog' && isAdmin && <CatalogTab />}
                        {activeTab === 'roles' && <RolesTab />}
                        {activeTab === 'backup' && <BackupTab form={form} set={set} />}
                        {activeTab === 'appearance' && <AppearanceTab />}

                        {!NO_SAVE_TABS.includes(activeTab) && (
                            <div className="mt-8 pt-6 border-t border-gray-200 flex items-center justify-end gap-3">
                                {saved && (
                                    <span className="flex items-center gap-1.5 text-sm text-green-600 font-medium">
                                        <CheckCircle className="w-4 h-4" /> Saved successfully
                                    </span>
                                )}
                                <button onClick={handleSave} disabled={saveMutation.isPending}
                                    className="px-6 py-2.5 bg-blue-600 text-white rounded-lg font-semibold
                             hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed
                             flex items-center gap-2 transition-colors text-sm">
                                    {saveMutation.isPending
                                        ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</>
                                        : <><Save className="w-4 h-4" /> Save Changes</>}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

// ── Tab: Business Info ────────────────────────────────────────────────────────

function BusinessInfoTab({ form, set }: TabProps) {
    const qc = useQueryClient();
    const fileRef = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState(false);
    const [logoError, setLogoError] = useState('');
    const [showLink, setShowLink] = useState(false);
    const [link, setLink] = useState('');

    // Saved on the server straight away; the form's Save button also sends logoUrl, which then matches.
    async function sendLogo(init: RequestInit) {
        setBusy(true);
        setLogoError('');
        try {
            const res = await fetch('/api/settings/logo', init);
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error ?? 'Could not save the logo');
            set('logoUrl', data.logoUrl ?? '');
            qc.invalidateQueries({ queryKey: ['settings'] });
            setShowLink(false);
            setLink('');
        } catch (e: any) {
            setLogoError(e.message);
        } finally {
            setBusy(false);
        }
    }

    function onFile(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = ''; // allow choosing the same file again
        if (!file) return;
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return setLogoError('Use a PNG, JPG or WebP image');
        if (file.size > 2 * 1024 * 1024) return setLogoError('Logo must be smaller than 2MB');
        const body = new FormData();
        body.append('file', file);
        sendLogo({ method: 'POST', body });
    }

    function applyLink() {
        const parsed = parseImageUrl(link);
        if ('error' in parsed) return setLogoError(parsed.error);
        sendLogo({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: parsed.url }) });
    }

    return (
        <Section title="Business Information"
            description="This information appears on receipts and reports">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Field label="Business Name" required>
                    <Input value={form.name} onChange={v => set('name', v)} placeholder="Baraka Shop" />
                </Field>
                <Field label="Phone Number">
                    <Input value={form.phone} onChange={v => set('phone', v)} placeholder="+254 700 000000" />
                </Field>
                <Field label="Email Address" required>
                    <Input type="email" value={form.email} onChange={v => set('email', v)} placeholder="info@shop.com" />
                </Field>
                <Field label="Timezone">
                    <Select value={form.timezone} onChange={v => set('timezone', v)}
                        options={TIMEZONES.map(tz => ({ value: tz, label: tz }))} />
                </Field>
                <Field label="Business Address" className="md:col-span-2">
                    <textarea
                        value={form.address}
                        onChange={e => set('address', e.target.value)}
                        rows={3}
                        placeholder="Nairobi, Kenya"
                        className={`${inputCls} resize-none`}
                    />
                </Field>
            </div>

            <div className="border-t pt-6 mt-2">
                <label className="block text-sm font-medium text-gray-700 mb-3">Business Logo</label>
                <div className="flex items-center gap-4">
                    <div className="relative w-24 h-24 border-2 border-dashed border-gray-300 rounded-lg
                          flex items-center justify-center bg-gray-50 overflow-hidden shrink-0">
                        {form.logoUrl
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={form.logoUrl} alt="logo" className="w-full h-full object-cover"
                                onError={() => setLogoError('That image could not be loaded')} />
                            : <Upload className="w-8 h-8 text-gray-400" />}
                        {busy && (
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                                <Loader2 className="w-6 h-6 text-white animate-spin" />
                            </div>
                        )}
                    </div>
                    <div className="min-w-0">
                        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={onFile} className="hidden" />
                        <div className="flex flex-wrap items-center gap-2">
                            <button type="button" disabled={busy} onClick={() => fileRef.current?.click()}
                                className="px-4 py-2 border border-gray-300 rounded-lg font-medium hover:bg-gray-50 text-sm disabled:opacity-50">
                                {form.logoUrl ? 'Change logo' : 'Upload Logo'}
                            </button>
                            <button type="button" disabled={busy} onClick={() => { setShowLink(v => !v); setLogoError(''); }}
                                className="px-4 py-2 text-sm text-blue-600 hover:underline">
                                Use a link
                            </button>
                            {form.logoUrl && (
                                <button type="button" disabled={busy}
                                    onClick={() => sendLogo({ method: 'DELETE' })}
                                    className="px-2 py-2 text-sm text-red-600 hover:underline">
                                    Remove
                                </button>
                            )}
                        </div>
                        <p className="text-xs text-gray-500 mt-2">PNG, JPG or WebP, max 2MB</p>
                        {showLink && (
                            <div className="flex gap-2 mt-2">
                                <input type="url" value={link} onChange={e => setLink(e.target.value)}
                                    placeholder="https://example.com/logo.png" className={inputCls} />
                                <button type="button" disabled={busy} onClick={applyLink}
                                    className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
                                    Use
                                </button>
                            </div>
                        )}
                        {logoError && <p className="text-xs text-red-600 mt-2">{logoError}</p>}
                    </div>
                </div>
            </div>
        </Section>
    );
}

// ── Tab: Currency & Tax ───────────────────────────────────────────────────────

function CurrencyTaxTab({ form, set }: TabProps) {
    const example = (100 + (100 * Number(form.tax_rate) / 100)).toFixed(2);
    return (
        <Section title="Currency & Tax Settings" description="Configure pricing and tax calculation">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Field label="Currency" required>
                    <Select value={form.currency} onChange={v => set('currency', v)}
                        options={CURRENCIES.map(c => ({ value: c, label: c }))} />
                </Field>
                <Field label="Tax Name">
                    <Input value={form.tax_name} onChange={v => set('tax_name', v)} placeholder="VAT" />
                </Field>
                <Field label="Tax Rate (%)" hint="Set to 0 for no tax">
                    <Input type="number" value={form.tax_rate} onChange={v => set('tax_rate', v)}
                        min="0" max="100" step="0.01" />
                </Field>
                <Field label="Price Display">
                    <Select value={form.price_includes_tax} onChange={v => set('price_includes_tax', v)}
                        options={[
                            { value: 'true', label: 'Prices include tax' },
                            { value: 'false', label: 'Prices exclude tax' },
                        ]} />
                </Field>
            </div>
            <div className="bg-blue-50 p-4 rounded-lg border border-blue-200 mt-2">
                <p className="text-sm text-blue-900">
                    <strong>Example:</strong> A product priced at {form.currency} 100 with {form.tax_rate}%{' '}
                    {form.tax_name} will cost {form.currency} {example} including tax.
                </p>
            </div>
        </Section>
    );
}

// ── Tab: POS ──────────────────────────────────────────────────────────────────

function POSTab({ form, set }: TabProps) {
    return (
        <Section title="POS Configuration" description="Customize your point of sale behaviour">
            <div className="space-y-3">
                <Toggle label="Auto-generate Receipts"
                    description="Automatically create receipt after each sale"
                    checked={form.auto_generate_receipt === 'true'}
                    onChange={v => set('auto_generate_receipt', String(v))} />
                <Toggle label="Require Customer Name"
                    description="Make customer name mandatory for all sales"
                    checked={form.require_customer_name === 'true'}
                    onChange={v => set('require_customer_name', String(v))} />
                <Toggle label="Allow Negative Stock"
                    description="Permit sales even when stock is zero"
                    checked={form.allow_negative_stock === 'true'}
                    onChange={v => set('allow_negative_stock', String(v))} />
            </div>
            <Field label="Receipt Footer Message" className="mt-6"
                hint="Appears at the bottom of all receipts">
                <textarea value={form.receipt_footer}
                    onChange={e => set('receipt_footer', e.target.value)} rows={3}
                    placeholder="Thank you for your business!"
                    className={`${inputCls} resize-none`} />
            </Field>
            <MpesaSettings />
        </Section>
    );
}

// ── Tab: Notifications ────────────────────────────────────────────────────────

function NotificationsTab({ form, set }: TabProps) {
    return (
        <Section title="Notification Preferences" description="Manage how you receive alerts and updates">
            <Field label="Low Stock Alert Threshold" hint="Alert when stock falls below this level" className="mb-5">
                <Input type="number" value={form.low_stock_threshold}
                    onChange={v => set('low_stock_threshold', v)} min="0" />
            </Field>
            <div className="space-y-3">
                <Toggle label="Email Notifications" description="Receive low-stock and other alerts via email"
                    checked={form.email_notifications === 'true'}
                    onChange={v => set('email_notifications', String(v))} />
                <Toggle label="SMS Notifications" description="Receive alerts via SMS"
                    checked={form.sms_notifications === 'true'}
                    onChange={v => set('sms_notifications', String(v))} />
                <Toggle label="Daily Sales Report" description="Receive end-of-day summary via email"
                    checked={form.daily_report_email === 'true'}
                    onChange={v => set('daily_report_email', String(v))} />
            </div>
        </Section>
    );
}

// ── Tab: Online Store ("Sell with us") ────────────────────────────────────────

function OnlineStoreTab({ form, set }: TabProps) {
    const on = form.sell_with_us_enabled === 'true';
    return (
        <Section title="Sell with us" description="Add a section to your online store that invites people to supply you or open their own shop">
            <Toggle label="Show “Sell with us” on my online store"
                description="Applications to supply you arrive under Seller requests, and you are emailed each time"
                checked={on} onChange={v => set('sell_with_us_enabled', String(v))} />

            {on && (
                <div className="mt-6 space-y-5">
                    <Field label="Heading" hint="Leave empty to use “Sell with us”">
                        <Input value={form.sell_with_us_title} maxLength={40} placeholder="Sell with us"
                            onChange={v => set('sell_with_us_title', v)} />
                    </Field>
                    <Field label="Short description" hint="One or two sentences shown next to the options">
                        <Input value={form.sell_with_us_text} maxLength={200}
                            placeholder="Grow with us. Supply us products, or open an online shop of your own."
                            onChange={v => set('sell_with_us_text', v)} />
                    </Field>
                    <div className="space-y-3">
                        <Toggle label="Accept applications to supply products" description="Shows the “Apply to supply” form"
                            checked={form.sell_with_us_suppliers !== 'false'}
                            onChange={v => set('sell_with_us_suppliers', String(v))} />
                        <Toggle label="Invite people to open their own shop" description="Shows a “Create your shop” button that goes to sign-up and records that you referred them"
                            checked={form.sell_with_us_merchants !== 'false'}
                            onChange={v => set('sell_with_us_merchants', String(v))} />
                    </div>
                    <p className="text-xs text-gray-600">Your online store must be switched on for this section to appear. Changes show on the store straight away after saving.</p>
                </div>
            )}
        </Section>
    );
}

// ── Tab: Users ────────────────────────────────────────────────────────────────

function UserManagementTab() {
    const { data: users = [] } = useMerchantsUsers() as { data: CurrentUser[] };
    const { mutateAsync: toggleStatus } = useToggleUserStatus();
    const [pendingUser, setPendingUser] = useState<CurrentUser | null>(null);
    const [toggling, setToggling] = useState(false);

    async function handleToggle() {
        if (!pendingUser) return;
        setToggling(true);
        try {
            await toggleStatus({ id: pendingUser.id, isActive: !pendingUser.isActive });
            setPendingUser(null);
        } finally {
            setToggling(false);
        }
    }

    return (
        <Section title="User Management" description="Manage workers and their access"
            action={
                <Link href="/settings/add"
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700
                     flex items-center gap-2 text-sm transition-colors">
                    <Users className="w-4 h-4" /> Add User
                </Link>
            }>
            <div className="border border-gray-200 rounded-lg overflow-x-auto">
                <table className="w-full min-w-[640px]">
                    <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                            {['Name', 'Email', 'Role', 'Status', 'Actions'].map(h => (
                                <th key={h}
                                    className={`px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide
                              ${h === 'Actions' ? 'text-right' : 'text-left'}`}>
                                    {h}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                        {users.length === 0 ? (
                            <tr>
                                <td colSpan={5} className="px-6 py-10 text-center text-sm text-gray-400">
                                    No users found.
                                </td>
                            </tr>
                        ) : users.map((user: CurrentUser) => (
                            <tr key={user.id} className="hover:bg-gray-50 transition-colors">
                                <td className="px-6 py-4 text-sm font-medium text-gray-900">{user.name}</td>
                                <td className="px-6 py-4 text-sm text-gray-600">{user.email}</td>
                                <td className="px-6 py-4">
                                    <span className="px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800 rounded-full">
                                        {user?.role?.name || 'No Role'}
                                    </span>
                                </td>
                                <td className="px-6 py-4">
                                    <span className={`px-2 py-1 text-xs font-medium rounded-full ${user.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-500'}`}>
                                        {user.isActive ? 'Active' : 'Inactive'}
                                    </span>
                                </td>
                                <td className="px-6 py-4 text-right">
                                    <div className="flex items-center justify-end gap-4 text-sm">
                                        <Link href={`/settings/users/${user.id}/edit`}
                                            className="text-blue-600 hover:text-blue-900 flex items-center gap-1">
                                            <Pencil className="w-3.5 h-3.5" /> Edit
                                        </Link>
                                        <button onClick={() => setPendingUser(user)}
                                            className={`flex items-center gap-1 ${user.isActive
                                                ? 'text-red-600 hover:text-red-900'
                                                : 'text-green-600 hover:text-green-900'}`}>
                                            {user.isActive
                                                ? <><UserX className="w-3.5 h-3.5" /> Deactivate</>
                                                : <><UserCheck className="w-3.5 h-3.5" /> Activate</>}
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {pendingUser && (
                <ConfirmDialog user={pendingUser} loading={toggling}
                    onConfirm={handleToggle}
                    onCancel={() => !toggling && setPendingUser(null)} />
            )}
        </Section>
    );
}

// ── Tab: Security ─────────────────────────────────────────────────────────────

function SecurityTab({ form, set }: TabProps) {
    return (
        <Section title="Security Settings" description="Configure security and authentication options">
            <div className="space-y-3">
                <Toggle label="Require Password Change" description="Force password change every 90 days"
                    checked={form.require_password_change === 'true'}
                    onChange={v => set('require_password_change', String(v))} />
                <Toggle label="Two-Factor Authentication" description="Add extra security layer for logins"
                    checked={form.two_factor_auth === 'true'}
                    onChange={v => set('two_factor_auth', String(v))} />
            </div>

            <Field label="Session Timeout (minutes)" hint="Auto-logout after period of inactivity"
                className="mt-5">
                <Input type="number" value={form.session_timeout}
                    onChange={v => set('session_timeout', v)} min="5" max="1440" />
            </Field>

            <div className="border-t pt-5 mt-5">
                <h3 className="font-medium text-gray-900 mb-3 text-sm">Password Requirements</h3>
                <ul className="space-y-2">
                    {['Minimum 8 characters', 'At least one uppercase letter',
                        'At least one number', 'At least one special character'].map(r => (
                            <li key={r} className="flex items-center gap-2 text-sm text-gray-600">
                                <div className="w-2 h-2 bg-green-500 rounded-full shrink-0" />
                                {r}
                            </li>
                        ))}
                </ul>
            </div>
        </Section>
    );
}

// ── Tab: Backup ───────────────────────────────────────────────────────────────

function BackupTab({ form, set }: TabProps) {
    return (
        <Section title="Backup & Data Management" description="Protect your data with automatic backups">
            <div className="space-y-3">
                <Toggle label="Automatic Backups" description="Enable scheduled database backups"
                    checked={form.auto_backup === 'true'}
                    onChange={v => set('auto_backup', String(v))} />
                <Field label="Backup Frequency">
                    <Select value={form.backup_frequency} onChange={v => set('backup_frequency', v)}
                        disabled={form.auto_backup !== 'true'}
                        options={[
                            { value: 'hourly', label: 'Every Hour' },
                            { value: 'daily', label: 'Daily' },
                            { value: 'weekly', label: 'Weekly' },
                            { value: 'monthly', label: 'Monthly' },
                        ]} />
                </Field>
            </div>

            <div className="border-t pt-5 mt-5">
                <h3 className="font-medium text-gray-900 mb-3 text-sm">Manual Backup</h3>
                <div className="flex gap-3">
                    <button className="px-4 py-2 border border-gray-300 rounded-lg font-medium hover:bg-gray-50 flex items-center gap-2 text-sm">
                        <Database className="w-4 h-4" /> Backup Now
                    </button>
                    <button className="px-4 py-2 border border-gray-300 rounded-lg font-medium hover:bg-gray-50 flex items-center gap-2 text-sm">
                        <RefreshCw className="w-4 h-4" /> Restore
                    </button>
                </div>
            </div>

            <div className="border-t pt-5 mt-5">
                <h3 className="font-medium text-gray-900 mb-2 text-sm">Data Export</h3>
                <p className="text-sm text-gray-500 mb-4">Export your data for analysis or migration</p>
                <div className="flex flex-wrap gap-3">
                    {['Products (CSV)', 'Sales (CSV)', 'All Data (JSON)'].map(label => (
                        <button key={label}
                            className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50">
                            Export {label}
                        </button>
                    ))}
                </div>
            </div>
        </Section>
    );
}

type DraftPerm = CatalogPermission & { isNew?: boolean };
type DraftGroup = Omit<CatalogGroup, 'permissions'> & { isNew?: boolean; permissions: DraftPerm[] };

const slug = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function CatalogTab() {
    const { data, isLoading, error } = useCatalog();
    const save = useSaveCatalog();
    const [groups, setGroups] = useState<DraftGroup[] | null>(null);
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        if (data) setGroups(data.map(g => ({ ...g, permissions: g.permissions.map(p => ({ ...p })) })));
    }, [data]);

    if (error) return <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{(error as Error).message}</div>;
    if (isLoading || !groups) return <div className="flex justify-center py-10"><Loader2 className="w-8 h-8 text-blue-600 animate-spin" /></div>;

    const patchGroup = (gi: number, patch: Partial<DraftGroup>) =>
        setGroups(gs => gs!.map((g, i) => (i === gi ? { ...g, ...patch } : g)));

    const patchPerm = (gi: number, pi: number, patch: Partial<DraftPerm>) =>
        setGroups(gs => gs!.map((g, i) => i !== gi ? g : {
            ...g, permissions: g.permissions.map((p, j) => (j === pi ? { ...p, ...patch } : p)),
        }));

    function moveGroup(gi: number, dir: -1 | 1) {
        setGroups(gs => {
            const next = [...gs!]; const to = gi + dir;
            if (to < 0 || to >= next.length) return gs;
            [next[gi], next[to]] = [next[to], next[gi]];
            return next;
        });
    }

    function movePerm(gi: number, pi: number, to: number) {
        if (to === gi) return;
        setGroups(gs => {
            const next = gs!.map(g => ({ ...g, permissions: [...g.permissions] }));
            const [p] = next[gi].permissions.splice(pi, 1);
            next[to].permissions.push(p);
            return next;
        });
    }

    function toggleDefault(gi: number, pi: number, role: string, on: boolean) {
        const cur = groups![gi].permissions[pi].defaultRoleKeys;
        patchPerm(gi, pi, { defaultRoleKeys: on ? [...cur, role] : cur.filter(r => r !== role) });
    }

    async function handleSave() {
        const payload = groups!.map(g => ({
            key: g.key || slug(g.label),
            label: g.label,
            permissions: g.permissions.map(({ isNew, ...p }) => p),
        }));
        try {
            await save.mutateAsync(payload);
            setSaved(true);
            setTimeout(() => setSaved(false), 3000);
        } catch { /* shown below */ }
    }

    const groupOptions = groups.map((g, i) => ({ value: String(i), label: g.label || '(unnamed)' }));

    return (
        <Section title="Permission Catalog"
            description="Platform-wide groups and permissions. Changes apply to every merchant."
            action={
                <button onClick={() => setGroups(gs => [...gs!, { key: '', label: 'New group', isSystem: false, isNew: true, permissions: [] }])}
                    className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 flex items-center gap-2">
                    <Plus className="w-4 h-4" /> Add group
                </button>
            }>
            {save.isError && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                    {(save.error as Error).message}
                </div>
            )}
            <p className="text-xs text-gray-500">
                A permission key only has an effect once a route calls <code>hasPermission(&apos;that.key&apos;)</code>.
                Built-in groups and permissions can be renamed and moved but not deleted.
            </p>

            {groups.map((g, gi) => (
                <div key={gi} className="border border-gray-200 rounded-lg">
                    <div className="flex items-center gap-2 p-3 bg-gray-50 border-b border-gray-200">
                        <Input value={g.label} onChange={v => patchGroup(gi, { label: v })} className="max-w-xs" />
                        <button onClick={() => moveGroup(gi, -1)} disabled={gi === 0} className="p-1.5 text-gray-500 hover:text-gray-900 disabled:opacity-30"><ArrowUp className="w-4 h-4" /></button>
                        <button onClick={() => moveGroup(gi, 1)} disabled={gi === groups.length - 1} className="p-1.5 text-gray-500 hover:text-gray-900 disabled:opacity-30"><ArrowDown className="w-4 h-4" /></button>
                        <button onClick={() => setGroups(gs => gs!.filter((_, i) => i !== gi))} disabled={g.isSystem}
                            title={g.isSystem ? 'Built-in group' : 'Delete group'}
                            className="ml-auto p-1.5 text-red-500 hover:bg-red-50 rounded disabled:opacity-30 disabled:cursor-not-allowed">
                            <Trash2 className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="divide-y divide-gray-100 overflow-x-auto">
                        {g.permissions.map((p, pi) => (
                            <div key={pi} className="grid grid-cols-12 gap-2 items-center p-3 min-w-[760px]">
                                <div className="col-span-3"><Input value={p.key} disabled={!p.isNew} onChange={v => patchPerm(gi, pi, { key: v })} placeholder="invoices.view" /></div>
                                <div className="col-span-3"><Input value={p.label} onChange={v => patchPerm(gi, pi, { label: v })} placeholder="Label" /></div>
                                <div className="col-span-2"><Select value={String(gi)} onChange={v => movePerm(gi, pi, Number(v))} options={groupOptions} /></div>
                                <label className="col-span-1 flex items-center gap-1 text-xs text-gray-600">
                                    <input type="checkbox" checked={p.adminOnly} onChange={e => patchPerm(gi, pi, { adminOnly: e.target.checked })} /> Admin only
                                </label>
                                {DEFAULT_ROLE_KEYS.map(k => (
                                    <label key={k} className="col-span-1 flex items-center gap-1 text-xs text-gray-600">
                                        <input type="checkbox" disabled={p.adminOnly}
                                            checked={!p.adminOnly && p.defaultRoleKeys.includes(k)}
                                            onChange={e => toggleDefault(gi, pi, k, e.target.checked)} />
                                        {k === 'manager' ? 'Mgr' : 'Cash'}
                                    </label>
                                ))}
                                <button onClick={() => patchGroup(gi, { permissions: g.permissions.filter((_, j) => j !== pi) })}
                                    disabled={p.isSystem} title={p.isSystem ? 'Built-in permission' : 'Delete permission'}
                                    className="col-span-1 justify-self-end p-1.5 text-red-500 hover:bg-red-50 rounded disabled:opacity-30 disabled:cursor-not-allowed">
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        ))}
                        <div className="p-3">
                            <button onClick={() => patchGroup(gi, {
                                permissions: [...g.permissions, { key: '', label: '', adminOnly: false, defaultRoleKeys: [], isSystem: false, isNew: true }],
                            })} className="text-sm text-blue-600 hover:text-blue-800 flex items-center gap-1">
                                <Plus className="w-3.5 h-3.5" /> Add permission
                            </button>
                        </div>
                    </div>
                </div>
            ))}

            <div className="flex items-center justify-end gap-3">
                {saved && <span className="flex items-center gap-1.5 text-sm text-green-600 font-medium"><CheckCircle className="w-4 h-4" /> Saved</span>}
                <button onClick={handleSave} disabled={save.isPending}
                    className="px-6 py-2.5 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 disabled:bg-gray-400 flex items-center gap-2 text-sm">
                    {save.isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</> : <><Save className="w-4 h-4" /> Save Catalog</>}
                </button>
            </div>
        </Section>
    );
}

function RolesTab() {
    const { data, isLoading, error } = useRoles();
    const create = useCreateRole();
    const update = useUpdateRole();
    const remove = useDeleteRole();

    const [selectedId, setSelectedId] = useState<string | 'new' | null>(null);
    const [draft, setDraft] = useState<RoleDraft | null>(null);
    const [saved, setSaved] = useState(false);
    const [err, setErr] = useState('');

    useEffect(() => {
        if (!data || selectedId === 'new') return;
        const r = data.roles.find(r => r.id === selectedId) ?? data.roles[0];
        if (r) {
            setSelectedId(r.id);
            setDraft({ name: r.name, description: r.description ?? '', level: r.level, permissions: r.permissions });
        }
    }, [data, selectedId]);

    if (error) return <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{(error as Error).message}</div>;
    if (isLoading || !data || !draft) return <div className="flex justify-center py-10"><Loader2 className="w-8 h-8 text-blue-600 animate-spin" /></div>;

    const isNew = selectedId === 'new';
    const role = data.roles.find(r => r.id === selectedId);
    const editable = isNew || !!role?.editable;
    const grantable = new Set(data.grantable);
    const busy = create.isPending || update.isPending || remove.isPending;

    function startNew() {
        setErr('');
        setSelectedId('new');
        setDraft({ name: '', description: '', level: Math.min(10, data!.maxLevel), permissions: [] });
    }

    function toggle(key: string, on: boolean) {
        setDraft(d => d && { ...d, permissions: on ? [...d.permissions, key] : d.permissions.filter(k => k !== key) });
    }

    async function handleSave() {
        setErr('');
        try {
            if (isNew) {
                const r = await create.mutateAsync(draft!);
                setSelectedId(r.id);
            } else {
                await update.mutateAsync({ id: selectedId as string, ...draft! });
            }
            setSaved(true);
            setTimeout(() => setSaved(false), 3000);
        } catch (e) { setErr((e as Error).message); }
    }

    async function handleDelete() {
        if (!role || !confirm(`Delete the "${role.name}" role?`)) return;
        setErr('');
        try { await remove.mutateAsync(role.id); setSelectedId(null); }
        catch (e) { setErr((e as Error).message); }
    }

    return (
        <Section title="Roles & Permissions"
            description="Create roles and choose what each can do. Admin always has full access."
            action={
                <button onClick={startNew}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 flex items-center gap-2 text-sm">
                    <Plus className="w-4 h-4" /> New role
                </button>
            }>
            <div className="flex flex-col md:flex-row gap-4 md:gap-6">
                {/* Role list */}
                <div className="w-full md:w-56 md:shrink-0 border border-gray-200 rounded-lg overflow-hidden self-start">
                    {data.roles.map(r => (
                        <button key={r.id} onClick={() => { setErr(''); setSelectedId(r.id); }}
                            className={`w-full text-left px-4 py-3 border-l-4 border-b border-b-gray-100 ${selectedId === r.id ? 'bg-blue-50 border-l-blue-700' : 'border-l-transparent hover:bg-gray-50'}`}>
                            <p className="text-sm font-medium text-gray-900">{r.name}</p>
                            <p className="text-xs text-gray-500">{r.userCount} user{r.userCount === 1 ? '' : 's'}{r.isAdmin ? ' · locked' : ''}</p>
                        </button>
                    ))}
                    {isNew && <div className="px-4 py-3 text-sm text-blue-700 bg-blue-50 border-l-4 border-l-blue-700">New role…</div>}
                </div>

                {/* Editor */}
                <div className="flex-1 min-w-0 space-y-5">
                    {err && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{err}</div>}
                    {!editable && (
                        <div className="bg-gray-50 border border-gray-200 text-gray-600 px-4 py-3 rounded-lg text-sm">
                            {role?.isAdmin ? 'Admin is locked and always has every permission.' : 'You can only edit roles ranked below your own.'}
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <Field label="Role name" required>
                            <Input value={draft.name} disabled={!editable} onChange={v => setDraft(d => d && { ...d, name: v })} placeholder="Supervisor" />
                        </Field>
                        <Field label="Level" hint={`1–${data.maxLevel}. Higher ranks manage lower ones`}>
                            <Input type="number" min="1" max={String(data.maxLevel)} value={String(draft.level)}
                                disabled={!editable || !!role?.isAdmin}
                                onChange={v => setDraft(d => d && { ...d, level: Number(v) })} />
                        </Field>
                        <Field label="Description" className="md:col-span-2">
                            <Input value={draft.description} disabled={!editable} onChange={v => setDraft(d => d && { ...d, description: v })} />
                        </Field>
                    </div>

                    <div className="border border-gray-200 rounded-lg overflow-hidden">
                        {data.catalog.map(group => (
                            <div key={group.key}>
                                <div className="px-6 py-2 bg-gray-50 border-b border-gray-100 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                                    {group.label}
                                </div>
                                {group.permissions.map(p => {
                                    const locked = !editable || p.adminOnly || !grantable.has(p.key);
                                    const checked = role?.isAdmin ? true : draft.permissions.includes(p.key) && !p.adminOnly;
                                    return (
                                        <label key={p.key} className="flex items-center justify-between px-6 py-2.5 border-b border-gray-100 hover:bg-gray-50">
                                            <span className="text-sm text-gray-800">
                                                {p.label}
                                                {p.adminOnly && <span className="ml-2 text-xs text-gray-400">Admin only</span>}
                                                {!p.adminOnly && !grantable.has(p.key) && <span className="ml-2 text-xs text-gray-400">you don&apos;t hold this</span>}
                                            </span>
                                            <input type="checkbox" checked={checked} disabled={locked}
                                                onChange={e => toggle(p.key, e.target.checked)}
                                                className="w-4 h-4 rounded border-gray-300 text-blue-600 disabled:opacity-40 disabled:cursor-not-allowed" />
                                        </label>
                                    );
                                })}
                            </div>
                        ))}
                    </div>

                    <div className="flex items-center justify-between">
                        {role && !role.isSystem && editable ? (
                            <button onClick={handleDelete} disabled={busy} className="text-sm text-red-600 hover:text-red-800 flex items-center gap-1">
                                <Trash2 className="w-4 h-4" /> Delete role
                            </button>
                        ) : <span />}
                        <div className="flex items-center gap-3">
                            {saved && <span className="flex items-center gap-1.5 text-sm text-green-600 font-medium"><CheckCircle className="w-4 h-4" /> Saved</span>}
                            {editable && (
                                <button onClick={handleSave} disabled={busy || !draft.name.trim()}
                                    className="px-6 py-2.5 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 disabled:bg-gray-400 flex items-center gap-2 text-sm">
                                    {busy ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</> : <><Save className="w-4 h-4" /> {isNew ? 'Create role' : 'Save role'}</>}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </Section>
    );
}

// ── Tab: Appearance ───────────────────────────────────────────────────────────

function AppearanceTab() {
    const [theme, setTheme] = useState<ThemeMode>('light');
    const [fontSize, setFontSizeState] = useState<FontSize>('medium');
    const [primary, setPrimaryState] = useState(DEFAULT_PRIMARY);
    const [customText, setCustomText] = useState(DEFAULT_PRIMARY);

    // Stored per browser, so read it after mount
    useEffect(() => {
        setTheme(getTheme()); setFontSizeState(getFontSize());
        const p = getPrimary(); setPrimaryState(p); setCustomText(p);
        // Another device changed the look: follow it
        const reload = () => {
            setTheme(getTheme()); setFontSizeState(getFontSize());
            const q = getPrimary(); setPrimaryState(q); setCustomText(q);
        };
        window.addEventListener('prefs-changed', reload);
        return () => window.removeEventListener('prefs-changed', reload);
    }, []);

    function pickPrimary(hex: string) {
        setPrimaryState(hex); setCustomText(hex); setPrimary(hex);
    }
    const customHex = normalizeHex(customText);
    const lowContrast = contrastWithWhite(primary) < 3;

    return (
        <Section title="Appearance" description="Customize the look and feel of your system">
            <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-3">Theme</label>
                <div className="grid grid-cols-3 gap-4 max-w-xs">
                    {[
                        { value: 'light', label: 'Light', bg: 'from-blue-400 to-blue-600' },
                        { value: 'dark', label: 'Dark', bg: 'from-gray-600 to-gray-900' },
                        { value: 'auto', label: 'Auto', bg: 'from-blue-400 to-gray-800' },
                    ].map(t => (
                        <button key={t.value} onClick={() => { const m = t.value as ThemeMode; setTheme(m); saveTheme(m); }}
                            className={`p-3 border-2 rounded-lg text-left transition-colors ${theme === t.value ? 'border-blue-600' : 'border-gray-200 hover:border-gray-300'}`}>
                            <div className={`w-full h-12 bg-gradient-to-br ${t.bg} rounded mb-2`} />
                            <p className="text-xs font-medium text-gray-700">{t.label}</p>
                        </button>
                    ))}
                </div>
            </div>
            <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-1">Primary color</label>
                <p className="text-xs text-gray-500 mb-3">Buttons, links, highlights and the active menu item. Saved to your account, so it follows you to every device.</p>
                <div className="flex flex-wrap gap-3">
                    {PRIMARY_PRESETS.map(c => (
                        <button key={c.hex} type="button" onClick={() => pickPrimary(c.hex)} title={c.label} aria-label={c.label}
                            className={`w-9 h-9 rounded-full border-2 flex items-center justify-center transition ${primary === c.hex ? 'border-gray-900 scale-110' : 'border-white shadow ring-1 ring-gray-200'}`}
                            style={{ backgroundColor: c.hex }}>
                            {primary === c.hex && <CheckCircle className="w-4 h-4 text-white" />}
                        </button>
                    ))}
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                    <label className="text-sm text-gray-700">Custom</label>
                    <input type="color" value={customHex ?? primary} onChange={e => pickPrimary(e.target.value)}
                        className="w-10 h-9 p-0.5 border border-gray-300 rounded cursor-pointer bg-white" aria-label="Pick a custom color" />
                    <input value={customText} onChange={e => { setCustomText(e.target.value); const h = normalizeHex(e.target.value); if (h) { setPrimaryState(h); setPrimary(h); } }}
                        placeholder="#16a34a" maxLength={7}
                        className={`w-28 px-3 py-2 border rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 ${customHex ? 'border-gray-300' : 'border-red-400'}`} />
                    {primary !== DEFAULT_PRIMARY && (
                        <button type="button" onClick={() => pickPrimary(DEFAULT_PRIMARY)} className="text-sm text-blue-600 hover:underline">Reset to default</button>
                    )}
                </div>
                {lowContrast && <p className="mt-2 text-xs text-amber-600">This color is quite light: white text on buttons may be hard to read. Pick a darker shade.</p>}
            </div>
            <Field label="Font Size">
                <Select value={fontSize} onChange={(v) => { setFontSizeState(v as FontSize); setFontSize(v as FontSize); }} options={[
                    { value: 'small', label: 'Small' },
                    { value: 'medium', label: 'Medium (Default)' },
                    { value: 'large', label: 'Large' },
                ]} />
            </Field>
        </Section>
    );
}

// ── Confirm dialog ────────────────────────────────────────────────────────────

function ConfirmDialog({ user, onConfirm, onCancel, loading }: {
    user: User; onConfirm: () => void; onCancel: () => void; loading: boolean;
}) {
    const active = user.isActive;
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 space-y-4">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${active ? 'bg-red-100' : 'bg-green-100'}`}>
                    {active
                        ? <UserX className="w-6 h-6 text-red-600" />
                        : <UserCheck className="w-6 h-6 text-green-600" />}
                </div>
                <div className="text-center">
                    <h3 className="font-semibold text-gray-900">{active ? 'Deactivate' : 'Activate'} User</h3>
                    <p className="text-sm text-gray-500 mt-1">
                        Are you sure you want to {active ? 'deactivate' : 'activate'}{' '}
                        <span className="font-medium text-gray-800">{user.name}</span>?
                        {active && ' They will lose access immediately.'}
                    </p>
                </div>
                <div className="flex gap-3">
                    <button onClick={onCancel} disabled={loading}
                        className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium
                       hover:bg-gray-50 disabled:opacity-50">
                        Cancel
                    </button>
                    <button onClick={onConfirm} disabled={loading}
                        className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium text-white
                        flex items-center justify-center gap-2 disabled:opacity-60 ${active ? 'bg-red-600 hover:bg-red-700' : 'bg-green-600 hover:bg-green-700'}`}>
                        {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                        {active ? 'Deactivate' : 'Activate'}
                    </button>
                </div>
            </div>
        </div>
    );
}

// ── Shared primitives ─────────────────────────────────────────────────────────

type TabProps = {
    form: MerchantSettings;
    set: <K extends keyof MerchantSettings>(key: K, value: string) => void;
};

// Fix 1: text-gray-900 + bg-white ensures readable text in all inputs
const inputCls = [
    'w-full px-4 py-2 border border-gray-300 rounded-lg',
    'text-sm text-gray-900 bg-white placeholder-gray-400',
    'focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent',
    'disabled:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed',
].join(' ');

function Input({
    onChange, className = '', ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> & {
    onChange?: (v: string) => void;
}) {
    return (
        <input
            {...props}
            onChange={e => onChange?.(e.target.value)}
            className={`${inputCls} ${className}`}
        />
    );
}

function Select({
    options, onChange, disabled, className = '', ...props
}: Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> & {
    options: { value: string; label: string }[];
    onChange?: (v: string) => void;
}) {
    return (
        <select
            {...props}
            disabled={disabled}
            onChange={e => onChange?.(e.target.value)}
            className={`${inputCls} ${disabled ? 'opacity-50 cursor-not-allowed' : ''} ${className}`}
        >
            {options.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
            ))}
        </select>
    );
}

function Toggle({ label, description, checked, onChange }: {
    label: string; description: string; checked: boolean; onChange: (v: boolean) => void;
}) {
    return (
        <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-100">
            <div className="pr-4">
                <p className="text-sm font-medium text-gray-900">{label}</p>
                <p className="text-xs text-gray-500 mt-0.5">{description}</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}
                    className="sr-only peer" />
                <div className="w-11 h-6 bg-gray-200 rounded-full peer
                        peer-focus:ring-2 peer-focus:ring-blue-300
                        peer-checked:bg-blue-600
                        after:content-[''] after:absolute after:top-[2px] after:left-[2px]
                        after:bg-white after:border after:border-gray-300 after:rounded-full
                        after:h-5 after:w-5 after:transition-all
                        peer-checked:after:translate-x-full peer-checked:after:border-white" />
            </label>
        </div>
    );
}

function Field({ label, hint, required, className = '', children }: {
    label: string; hint?: string; required?: boolean; className?: string; children: React.ReactNode;
}) {
    return (
        <div className={className}>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
                {label}
                {required && <span className="text-red-500 ml-0.5">*</span>}
                {hint && <span className="text-xs text-gray-400 font-normal ml-1.5">— {hint}</span>}
            </label>
            {children}
        </div>
    );
}

function Section({ title, description, action, children }: {
    title: string; description?: string; action?: React.ReactNode; children: React.ReactNode;
}) {
    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-1">
                <div>
                    <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
                    {description && <p className="text-sm text-gray-500 mt-0.5">{description}</p>}
                </div>
                {action}
            </div>
            {children}
        </div>
    );
}

// ── Constants ─────────────────────────────────────────────────────────────────

const CURRENCIES = ['KES', 'USD', 'EUR', 'GBP', 'UGX', 'TZS', 'ZAR', 'NGN'];

const TIMEZONES = [
    'Africa/Nairobi', 'Africa/Lagos', 'Africa/Cairo', 'Africa/Johannesburg',
    'Europe/London', 'Europe/Paris', 'America/New_York', 'America/Los_Angeles',
    'Asia/Dubai', 'Asia/Singapore',
];