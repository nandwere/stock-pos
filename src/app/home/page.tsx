import type { Metadata } from 'next';
import { LandingNav } from '@/components/landing/LandingNav';
import { DeepDives, Faq, FAQS, FinalCta, Features, Hero, HowItWorks, LandingFooter, Pricing, Strip } from '@/components/landing/Sections';
import { getPlans, getDefaultPlan } from '@/lib/plans.server';
import { platformDetails } from '@/lib/billing.server';
import { getSession } from '@/lib/auth';

export const dynamic = 'force-dynamic'; // plans and prices come from the database

const TITLE = 'Stock POS: point of sale and stock control for your shop';
const DESCRIPTION =
  'Ring up sales, track every product, manage credit customers and see how your business is doing. Stock POS runs in your browser on any phone, tablet or computer.';

export function generateMetadata(): Metadata {
  const { appUrl } = platformDetails();
  return {
    title: TITLE,
    description: DESCRIPTION,
    metadataBase: appUrl ? new URL(appUrl) : undefined,
    alternates: { canonical: '/' },
    openGraph: { title: TITLE, description: DESCRIPTION, type: 'website', url: '/' },
    twitter: { card: 'summary', title: TITLE, description: DESCRIPTION },
  };
}

export default async function LandingPage() {
  const { name, appUrl } = platformDetails();
  const [allPlans, defaultPlan, session] = await Promise.all([getPlans(), getDefaultPlan(), getSession().catch(() => null)]);
  const plans = allPlans.filter((p) => p.isActive && p.isPublic);

  const trialLine = defaultPlan?.trialDays != null && defaultPlan.trialDays > 0 ? `${defaultPlan.trialDays}-day free ${defaultPlan.name} trial. No card needed.` : null;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        name,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        description: DESCRIPTION,
        ...(appUrl ? { url: appUrl } : {}),
        offers: plans.filter((p) => !p.contactOnly).map((p) => ({ '@type': 'Offer', name: p.name, price: p.price, priceCurrency: 'KES' })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: FAQS.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      },
    ],
  };

  return (
    // auth-light keeps the page on the light palette whatever theme was chosen inside the app
    <div className="auth-light min-h-screen bg-white text-gray-900 antialiased">
      <a href="#features" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-blue-700">Skip to content</a>
      <LandingNav name={name} signedIn={!!session} />
      <main>
        <Hero trialLine={trialLine} />
        <Strip />
        <Features />
        <DeepDives />
        <HowItWorks />
        <Pricing plans={plans} />
        <Faq />
        <FinalCta />
      </main>
      <LandingFooter name={name} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </div>
  );
}
