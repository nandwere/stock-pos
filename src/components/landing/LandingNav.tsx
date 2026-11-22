'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Menu, ShoppingBag, X } from 'lucide-react';

const LINKS = [
  { href: '#features', label: 'Features' },
  { href: '#how', label: 'How it works' },
  { href: '#pricing', label: 'Pricing' },
  { href: '#faq', label: 'FAQ' },
];

export function LandingNav({ name, signedIn }: { name: string; signedIn: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-gray-200">
      <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
        <Link href="/home" className="flex items-center gap-2.5 font-bold text-gray-900 text-lg">
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-blue-600 text-white"><ShoppingBag className="w-5 h-5" /></span>
          {name}
        </Link>

        <nav aria-label="Main" className="hidden md:flex items-center gap-1">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="px-3 py-2 text-[15px] font-medium text-gray-800 hover:text-blue-700">{l.label}</a>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          {signedIn ? (
            <Link href="/" className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700">Open dashboard</Link>
          ) : (
            <>
              <Link href="/login" className="px-3 py-2 text-[15px] font-semibold text-gray-900 hover:text-blue-700">Sign in</Link>
              <Link href="/signup" className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 shadow-sm">Start free</Link>
            </>
          )}
        </div>

        <button className="md:hidden p-2 -mr-2 text-gray-900" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {open && (
        <div className="md:hidden border-t border-gray-200 bg-white px-5 pb-5 pt-2">
          <nav aria-label="Mobile" className="flex flex-col">
            {LINKS.map((l) => (
              <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="py-3 text-base font-medium text-gray-900 border-b border-gray-100">{l.label}</a>
            ))}
          </nav>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {signedIn ? (
              <Link href="/" className="col-span-2 text-center py-3 rounded-lg bg-blue-600 text-white font-semibold">Open dashboard</Link>
            ) : (
              <>
                <Link href="/login" className="text-center py-3 rounded-lg border border-gray-400 text-gray-900 font-semibold">Sign in</Link>
                <Link href="/signup" className="text-center py-3 rounded-lg bg-blue-600 text-white font-semibold">Start free</Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
