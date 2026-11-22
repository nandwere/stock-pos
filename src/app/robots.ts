import type { MetadataRoute } from 'next';
import { platformDetails } from '@/lib/billing.server';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  const { appUrl } = platformDetails();
  return {
    rules: [{ userAgent: '*', allow: ['/', '/home', '/signup', '/support', '/terms'], disallow: ['/api/'] }],
    ...(appUrl ? { sitemap: `${appUrl}/sitemap.xml` } : {}),
  };
}
