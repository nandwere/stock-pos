import Link from 'next/link';
import {
  ArrowRight, BarChart3, Check, ClipboardCheck, Globe, Package, ShieldCheck, ShoppingBag, Users, Wallet,
} from 'lucide-react';
import { FEATURE_NAMES, formatPlanPrice, limitLabel, type PlanConfig } from '@/lib/plans';
import { PhoneMock, PosMock, ReportMock, StockMock } from './Mockups';

const wrap = 'max-w-6xl mx-auto px-5';
const eyebrow = 'text-sm font-bold uppercase tracking-wider text-blue-700';

// ───────────────────────────── Hero ─────────────────────────────
export function Hero({ trialLine }: { trialLine: string | null }) {
  return (
    <section className="relative overflow-hidden bg-linear-to-br from-slate-950 via-blue-950 to-indigo-950 text-white">
      <div className="pointer-events-none absolute -top-40 -right-40 w-[34rem] h-[34rem] rounded-full bg-blue-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-48 -left-32 w-[30rem] h-[30rem] rounded-full bg-indigo-500/20 blur-3xl" />

      <div className={`${wrap} relative grid lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)] gap-12 items-center py-16 lg:py-24`}>
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 ring-1 ring-white/20 px-4 py-1.5 text-sm font-medium text-blue-100">
            <ShoppingBag className="w-4 h-4" /> Point of sale and stock control for your shop
          </span>
          <h1 className="mt-6 text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.05]">
            Sell faster. Know your stock. <span className="text-transparent bg-clip-text bg-linear-to-r from-sky-300 to-indigo-300">Get paid on time.</span>
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-blue-100 max-w-xl leading-relaxed">
            Stock POS helps you ring up sales, keep track of every product, manage customers who buy on credit, and see exactly how your business is doing, from any phone, tablet or computer.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup" className="inline-flex items-center gap-2 rounded-xl bg-white text-blue-900 font-bold px-6 py-3.5 text-base shadow-lg hover:bg-blue-50 transition-colors">
              Create your free account <ArrowRight className="w-5 h-5" />
            </Link>
            <a href="#how" className="inline-flex items-center rounded-xl ring-1 ring-white/40 text-white font-semibold px-6 py-3.5 text-base hover:bg-white/10 transition-colors">
              See how it works
            </a>
          </div>
          <p className="mt-5 text-sm text-blue-100/90">{trialLine ?? 'No card needed. Set up in a few minutes.'}</p>
        </div>

        <div className="relative lg:pl-6">
          <PosMock className="lg:rotate-1" />
          <div className="hidden sm:block absolute -bottom-6 -left-2 sm:-left-8 rounded-xl bg-white text-slate-900 shadow-xl ring-1 ring-slate-900/10 px-4 py-3 w-52" aria-hidden="true">
            <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700">Low stock</p>
            <p className="text-sm font-semibold mt-0.5">Sugar 1kg: 4 left</p>
          </div>
          <div className="hidden sm:block absolute -top-5 -right-1 sm:-right-4 rounded-xl bg-white text-slate-900 shadow-xl ring-1 ring-slate-900/10 px-4 py-3" aria-hidden="true">
            <p className="text-[11px] font-bold uppercase tracking-wide text-green-700">Today</p>
            <p className="text-lg font-extrabold">KES 48,200</p>
          </div>
          <p className="mt-4 sm:mt-10 text-xs text-blue-200/80 text-center lg:text-right">Screens simplified, with sample data</p>
        </div>
      </div>
    </section>
  );
}

// ───────────────────── Payment methods strip ─────────────────────
export function Strip() {
  return (
    <section className="bg-white border-b border-gray-200">
      <div className={`${wrap} py-6 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-[15px] text-gray-800`}>
        <span className="font-semibold text-gray-900">Record every kind of sale:</span>
        {['Cash', 'Mobile money', 'Card', 'Credit'].map((m) => (
          <span key={m} className="inline-flex items-center gap-1.5 font-medium"><Check className="w-4 h-4 text-green-600" /> {m}</span>
        ))}
        <span className="text-gray-700">in shops, minimarkets, hardware stores, salons and more</span>
      </div>
    </section>
  );
}

// ───────────────────────────── Features ─────────────────────────────
const FEATURES = [
  { icon: ShoppingBag, title: 'A quick point of sale', text: 'Tap products or scan a barcode, take the payment and print or share the receipt. Leave a sale on hold as a draft and finish it later.' },
  { icon: Package, title: 'Stock you can trust', text: 'See what you have, count it, adjust it, and get alerts when something is running low or finished. Every change in stock and price is kept in a history.' },
  { icon: Wallet, title: 'Credit sales under control', text: 'Sell on credit with a due date, record repayments as they come in, and see who owes you what at a glance.' },
  { icon: BarChart3, title: 'Reports that make sense', text: 'Sales summaries, cash collected by payment method and items sold, with exports you can open in Excel.' },
  { icon: Globe, title: 'Your own online store', text: 'Share one link so customers can browse your products and place an order, with pay on delivery. You confirm and fulfil it from the same screen.' },
  { icon: Users, title: 'Your team, your rules', text: 'Add staff and choose what each person can see and do. Track shifts, expenses and approvals, and switch on 2-step sign-in.' },
];

export function Features() {
  return (
    <section id="features" className="bg-gray-50 py-20 scroll-mt-16">
      <div className={wrap}>
        <div className="max-w-2xl">
          <p className={eyebrow}>Everything in one place</p>
          <h2 className="mt-2 text-3xl sm:text-4xl font-bold text-gray-900">Run the whole shop without the spreadsheets</h2>
          <p className="mt-3 text-lg text-gray-700">From the first sale of the morning to the last count of the evening, the tools you need are already connected.</p>
        </div>
        <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl bg-white border border-gray-200 p-6 shadow-sm hover:shadow-md hover:border-blue-300 transition">
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-linear-to-br from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/30"><Icon className="w-6 h-6" /></span>
              <h3 className="mt-5 text-lg font-bold text-gray-900">{title}</h3>
              <p className="mt-2 text-gray-700 leading-relaxed">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ───────────────────────────── Deep dives ─────────────────────────────
const DIVES = [
  {
    eyebrow: 'At the counter', title: 'Serve the next customer in seconds',
    text: 'Add items with a tap or a barcode scan, choose how they are paying and you are done. A good till should never slow you down.',
    points: ['Cash, mobile money, card or credit on the same sale', 'Draft sales to hold a basket while you serve someone else', 'Receipts as a PDF, ready to share on WhatsApp'],
    visual: <PosMock />,
  },
  {
    eyebrow: 'In the stockroom', title: 'Never be surprised by an empty shelf',
    text: 'Set how low is too low for each product and Stock POS tells you before a best-seller runs out. Count your stock when you want to check it.',
    points: ['Alerts for products running low or out of stock', 'Stock counts and adjustments with a clear history', 'Suppliers and categories to keep it organised'],
    visual: <StockMock />,
  },
  {
    eyebrow: 'At the end of the day', title: 'Know where your money went',
    text: 'See your sales, the cash you actually collected, and how customers paid. Export what you need and share it with your accountant.',
    points: ['Daily sales summary and items sold', 'Cash collected, split by payment method', 'Expenses with categories and approvals'],
    visual: <ReportMock />,
  },
  {
    eyebrow: 'Online', title: 'Let customers order from their phone',
    text: 'Switch on your store, share the link, and orders arrive in your dashboard. It uses the same products and stock, so nothing has to be entered twice.',
    points: ['One link for your whole shop, easy to share on WhatsApp', 'Pay on delivery, with your delivery fee and contact details', 'Confirm each order from your dashboard'],
    visual: <PhoneMock />,
  },
];

export function DeepDives() {
  return (
    <section className="bg-white py-20">
      <div className={`${wrap} space-y-24`}>
        {DIVES.map((d, i) => (
          <div key={d.title} className="grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
            <div className={i % 2 === 1 ? 'lg:order-2' : ''}>
              <p className={eyebrow}>{d.eyebrow}</p>
              <h2 className="mt-2 text-3xl font-bold text-gray-900">{d.title}</h2>
              <p className="mt-3 text-lg text-gray-700 leading-relaxed">{d.text}</p>
              <ul className="mt-6 space-y-3">
                {d.points.map((p) => (
                  <li key={p} className="flex items-start gap-3 text-[17px] text-gray-900">
                    <span className="mt-0.5 inline-flex items-center justify-center w-6 h-6 rounded-full bg-green-100 text-green-700 shrink-0"><Check className="w-4 h-4" /></span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>
            <div className={`rounded-3xl bg-linear-to-br from-blue-50 to-indigo-100 p-6 sm:p-10 ${i % 2 === 1 ? 'lg:order-1' : ''}`}>{d.visual}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

// ───────────────────────────── How it works ─────────────────────────────
const STEPS = [
  { n: 1, icon: ShieldCheck, title: 'Create your account', text: 'Sign up with your email and confirm it with a code. Choose a business code you will use to sign in.' },
  { n: 2, icon: ClipboardCheck, title: 'Add your products and team', text: 'Add your products and prices, and invite the people who work with you, each with the access they need.' },
  { n: 3, icon: ShoppingBag, title: 'Start selling', text: 'Ring up sales, watch your stock and check your reports. Upgrade when your business needs more.' },
];

export function HowItWorks() {
  return (
    <section id="how" className="bg-gray-50 py-20 scroll-mt-16">
      <div className={wrap}>
        <div className="max-w-2xl mx-auto text-center">
          <p className={eyebrow}>How it works</p>
          <h2 className="mt-2 text-3xl sm:text-4xl font-bold text-gray-900">Up and running in three steps</h2>
        </div>
        <ol className="mt-12 grid md:grid-cols-3 gap-6">
          {STEPS.map(({ n, icon: Icon, title, text }) => (
            <li key={n} className="relative rounded-2xl bg-white border border-gray-200 p-7 shadow-sm">
              <span className="absolute -top-4 left-7 inline-flex items-center justify-center w-9 h-9 rounded-full bg-blue-600 text-white font-bold shadow-md">{n}</span>
              <Icon className="w-8 h-8 text-blue-600 mt-2" />
              <h3 className="mt-4 text-lg font-bold text-gray-900">{title}</h3>
              <p className="mt-2 text-gray-700 leading-relaxed">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ───────────────────────────── Pricing ─────────────────────────────
export function Pricing({ plans }: { plans: PlanConfig[] }) {
  if (plans.length === 0) {
    return (
      <section id="pricing" className="bg-white py-20 scroll-mt-16">
        <div className="max-w-2xl mx-auto px-5 text-center">
          <p className={eyebrow}>Pricing</p>
          <h2 className="mt-2 text-3xl sm:text-4xl font-bold text-gray-900">Start free, upgrade when you are ready</h2>
          <p className="mt-3 text-lg text-gray-700">Create an account to see the plans and prices, and pay only when your business needs more.</p>
          <Link href="/signup" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-600 text-white font-semibold px-6 py-3 hover:bg-blue-700">
            Create your free account <ArrowRight className="w-5 h-5" />
          </Link>
        </div>
      </section>
    );
  }
  return (
    <section id="pricing" className="bg-white py-20 scroll-mt-16">
      <div className={wrap}>
        <div className="max-w-2xl mx-auto text-center">
          <p className={eyebrow}>Pricing</p>
          <h2 className="mt-2 text-3xl sm:text-4xl font-bold text-gray-900">Simple plans that grow with you</h2>
          <p className="mt-3 text-lg text-gray-700">Pay monthly, or for 3, 6 or 12 months at a time. Pay by M-Pesa and get an invoice and receipt for every payment.</p>
        </div>

        <div className={`mt-12 grid gap-6 sm:grid-cols-2 ${plans.length >= 4 ? 'lg:grid-cols-4' : plans.length === 3 ? 'lg:grid-cols-3' : ''} items-stretch`}>
          {plans.map((p) => {
            const free = !p.contactOnly && p.price === 0;
            const cta = p.contactOnly ? { href: '/support', label: 'Talk to us' } : free ? { href: '/signup', label: 'Start free' } : { href: '/signup', label: p.trialDays != null && p.trialDays > 0 ? `Try free for ${p.trialDays} days` : `Choose ${p.name}` };
            return (
              <div key={p.key} className={`relative flex flex-col rounded-2xl bg-white p-7 ${p.isPopular ? 'border-2 border-blue-600 shadow-xl shadow-blue-600/10' : 'border border-gray-300 shadow-sm'}`}>
                {p.isPopular && <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-blue-600 text-white text-xs font-bold px-3.5 py-1">Most popular</span>}
                <h3 className="text-xl font-bold text-gray-900">{p.name}</h3>
                {p.description && <p className="mt-1 text-gray-700">{p.description}</p>}

                <p className="mt-5 flex items-end gap-1.5">
                  {p.contactOnly ? <span className="text-3xl font-extrabold text-gray-900">Let&apos;s talk</span>
                    : free ? <span className="text-4xl font-extrabold text-gray-900">Free</span>
                    : <><span className="text-sm font-semibold text-gray-700 mb-1.5">KES</span><span className="text-4xl font-extrabold text-gray-900">{p.price.toLocaleString('en-KE')}</span><span className="text-gray-700 mb-1.5">/month</span></>}
                </p>
                <p className="sr-only">{formatPlanPrice(p)}</p>

                <Link href={cta.href} className={`mt-6 text-center rounded-xl font-semibold py-3 transition-colors ${p.isPopular ? 'bg-blue-600 text-white hover:bg-blue-700' : 'border border-gray-400 text-gray-900 hover:bg-gray-50'}`}>{cta.label}</Link>

                <ul className="mt-7 space-y-3 text-[15px] text-gray-900">
                  <li className="flex items-start gap-2.5"><Check className="w-5 h-5 text-green-600 shrink-0" /> <span><strong>{limitLabel(p.maxProducts)}</strong> products</span></li>
                  <li className="flex items-start gap-2.5"><Check className="w-5 h-5 text-green-600 shrink-0" /> <span><strong>{limitLabel(p.maxUsers)}</strong> {p.maxUsers === 1 ? 'user' : 'users'}</span></li>
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5"><Check className="w-5 h-5 text-green-600 shrink-0" /> {FEATURE_NAMES[f] ?? f}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ───────────────────────────── FAQ ─────────────────────────────
export const FAQS = [
  { q: 'What do I need to use Stock POS?', a: 'A phone, tablet or computer with an internet connection. Stock POS runs in your browser, so there is nothing to install. A barcode scanner or receipt printer is optional.' },
  { q: 'Can I try it before I pay?', a: 'Yes. Create an account and start on the plan shown above, no card needed. You can upgrade whenever you are ready.' },
  { q: 'How do I pay for a paid plan?', a: 'You choose a plan and a period, we issue an invoice, and you pay by M-Pesa and enter the confirmation code in the app. Once we confirm the payment your plan is updated and you get a receipt.' },
  { q: 'What happens if I stop paying?', a: 'You keep full access for 7 days after your plan ends. After that your account moves to the Free plan. Your data is not deleted, but the Free plan has lower limits.' },
  { q: 'Can my staff use it too?', a: 'Yes. Add staff accounts and choose what each person can see and do. You can also turn on 2-step sign-in with an email code.' },
  { q: 'Is my business data private?', a: 'Each business only ever sees its own data, and you decide who on your team can see what. You can download your reports and receipts whenever you like. Read our Terms for the details.' },
];

export function Faq() {
  return (
    <section id="faq" className="bg-gray-50 py-20 scroll-mt-16">
      <div className="max-w-3xl mx-auto px-5">
        <div className="text-center">
          <p className={eyebrow}>FAQ</p>
          <h2 className="mt-2 text-3xl sm:text-4xl font-bold text-gray-900">Questions we hear most</h2>
        </div>
        <div className="mt-10 space-y-3">
          {FAQS.map((f) => (
            <details key={f.q} className="group rounded-xl bg-white border border-gray-300 open:border-blue-400">
              <summary className="cursor-pointer list-none flex items-center justify-between gap-4 px-5 py-4 text-lg font-semibold text-gray-900">
                {f.q}
                <span className="text-blue-700 text-2xl leading-none group-open:rotate-45 transition-transform">+</span>
              </summary>
              <p className="px-5 pb-5 text-gray-800 leading-relaxed">{f.a}</p>
            </details>
          ))}
        </div>
        <p className="mt-8 text-center text-gray-800">Still have a question? <Link href="/support" className="text-blue-700 font-semibold underline underline-offset-4">Contact Support</Link></p>
      </div>
    </section>
  );
}

// ───────────────────────────── Final CTA + footer ─────────────────────────────
export function FinalCta() {
  return (
    <section className="bg-linear-to-br from-blue-700 via-blue-600 to-indigo-700 text-white">
      <div className="max-w-4xl mx-auto px-5 py-16 text-center">
        <h2 className="text-3xl sm:text-4xl font-bold">Ready to run your shop with confidence?</h2>
        <p className="mt-3 text-lg text-blue-100">Create your account in a couple of minutes.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/signup" className="inline-flex items-center gap-2 rounded-xl bg-white text-blue-900 font-bold px-7 py-3.5 shadow-lg hover:bg-blue-50">Create your free account <ArrowRight className="w-5 h-5" /></Link>
          <Link href="/support" className="inline-flex items-center rounded-xl ring-1 ring-white/50 font-semibold px-7 py-3.5 hover:bg-white/10">Talk to us</Link>
        </div>
      </div>
    </section>
  );
}

export function LandingFooter({ name }: { name: string }) {
  return (
    <footer className="bg-slate-950 text-slate-300">
      <div className={`${wrap} py-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-8`}>
        <div className="lg:col-span-2">
          <p className="flex items-center gap-2.5 font-bold text-white text-lg">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-blue-600"><ShoppingBag className="w-5 h-5" /></span> {name}
          </p>
          <p className="mt-3 max-w-sm text-slate-400">Point of sale and stock control for shops and small businesses.</p>
        </div>
        <div>
          <p className="font-semibold text-white mb-3">Product</p>
          <ul className="space-y-2">
            <li><a href="#features" className="hover:text-white">Features</a></li>
            <li><a href="#pricing" className="hover:text-white">Pricing</a></li>
            <li><a href="#faq" className="hover:text-white">FAQ</a></li>
          </ul>
        </div>
        <div>
          <p className="font-semibold text-white mb-3">Account</p>
          <ul className="space-y-2">
            <li><Link href="/signup" className="hover:text-white">Create account</Link></li>
            <li><Link href="/login" className="hover:text-white">Sign in</Link></li>
            <li><Link href="/support" className="hover:text-white">Contact Support</Link></li>
            <li><Link href="/terms" className="hover:text-white">Terms and Conditions</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-800">
        <p className={`${wrap} py-5 text-sm text-slate-400`}>© {new Date().getFullYear()} {name}. All rights reserved.</p>
      </div>
    </footer>
  );
}
