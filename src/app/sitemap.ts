import type { MetadataRoute } from 'next';
import { platformDetails } from '@/lib/billing.server';

export const dynamic = 'force-dynamic';

export default function sitemap(): MetadataRoute.Sitemap {
  const { appUrl } = platformDetails();
  if (!appUrl) return [];
  const now = new Date();
  return [
    { url: `${appUrl}/`, lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: `${appUrl}/signup`, lastModified: now, priority: 0.8 },
    { url: `${appUrl}/support`, lastModified: now, priority: 0.5 },
    { url: `${appUrl}/terms`, lastModified: now, priority: 0.3 },
  ];
}
