import { useEffect, useState } from 'react';

export type WhiteMonthlyOffer = 'loading' | 'ready' | 'soon';

/**
 * GET /api/config says whether STRIPE_PRICE_WHITE_MONTHLY is set.
 * A failed fetch stays on Coming soon so the button never errors on its own.
 */
export function useWhiteMonthlyAvailable(): WhiteMonthlyOffer {
  const [offer, setOffer] = useState<WhiteMonthlyOffer>('loading');

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/config', { headers: { accept: 'application/json' }, signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: unknown) => {
        const available =
          Boolean(body) &&
          typeof body === 'object' &&
          !Array.isArray(body) &&
          (body as { whiteMonthlyAvailable?: unknown }).whiteMonthlyAvailable === true;
        setOffer(available ? 'ready' : 'soon');
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setOffer('soon');
      });
    return () => controller.abort();
  }, []);

  return offer;
}
