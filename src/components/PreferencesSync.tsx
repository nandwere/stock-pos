'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchJson } from '@/lib/hooks/fetch-json';
import { adoptPrefs, getLocalPrefs, pushPrefs, DEFAULT_PRIMARY, type Prefs } from '@/lib/theme';

/**
 * Keeps theme, font size and primary colour in step with the user's account, so a change made on
 * one device shows up on the others (on the next focus or within a minute).
 */
export default function PreferencesSync() {
  const { data } = useQuery({
    queryKey: ['preferences'],
    queryFn: () => fetchJson<{ preferences: Partial<Prefs> }>('/api/me/preferences'),
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
    staleTime: 15_000,
    retry: false,
  });

  useEffect(() => {
    if (!data) return;
    if (Object.keys(data.preferences ?? {}).length > 0) { adoptPrefs(data.preferences); return; }
    // Nothing saved on the account yet: keep what this device already uses and save it
    const local = getLocalPrefs();
    if (local.theme !== 'light' || local.fontSize !== 'medium' || local.primary !== DEFAULT_PRIMARY) pushPrefs(local);
  }, [data]);

  return null;
}
