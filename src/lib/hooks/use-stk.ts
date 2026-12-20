import { useQuery } from '@tanstack/react-query';

/** Whether STK Push is usable for this business: `available` = its own till (POS, storefront), `platformAvailable` = paying its plan. */
export function useStkAvailability() {
  return useQuery({
    queryKey: ['mpesa', 'availability'],
    queryFn: async () => {
      const res = await fetch('/api/mpesa/stk');
      console.log('STK availability', res.status, res.headers.get('content-type'));
      if (!res.ok) return { available: false, platformAvailable: false };
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        console.warn('STK availability response not JSON', contentType);
        return { available: false, platformAvailable: false };
      }
      console.log('STK availability response', await res.clone().text());
      return (await res.json()) as { available: boolean; platformAvailable: boolean };
    },
    staleTime: 5 * 60_000,
  });
}
