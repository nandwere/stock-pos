// app/(dashboard)/DashboardClientLayout.tsx
'use client';

import { useState } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { BillingBanner } from '@/components/layout/BillingBanner';
import { ToastProvider } from '@/components/ui/toast-provider';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { CurrentUser } from '@/lib/auth';
import PreferencesSync from '@/components/PreferencesSync';

export default function DashboardClientLayout({
    children,
    user,
}: {
    children: React.ReactNode;
    user: CurrentUser | null;
}) {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);

    const pathname = usePathname();

    useEffect(() => {
        setIsSidebarOpen(false);
    }, [pathname]);

    return (
        <div className="flex min-h-screen bg-gray-100">
            {/* Mobile Sidebar */}
            {isSidebarOpen && (
                <div className="fixed inset-0 z-50 flex md:hidden">
                    <div className="fixed inset-0 bg-black/50" onClick={() => setIsSidebarOpen(false)} />
                    <div className="relative z-10 h-full shadow-xl">
                        <Sidebar user={user} />
                    </div>
                </div>
            )}

            {/* Desktop Sidebar */}
            <div className="hidden md:block sticky top-0 h-screen shrink-0">
                <Sidebar user={user} />
            </div>

            {/* Main */}
            <div className="flex flex-col flex-1 min-w-0">
                <Header
                    user={user}
                    open={isSidebarOpen}
                    onMenuClick={() => setIsSidebarOpen(!isSidebarOpen)}
                />

                <main className="flex-1 overflow-y-auto p-4">
                    <PreferencesSync />
                    <BillingBanner />
                    <ToastProvider>{children}</ToastProvider>
                </main>
            </div>
        </div>
    );
}