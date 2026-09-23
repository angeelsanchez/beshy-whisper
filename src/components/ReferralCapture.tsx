'use client';

import { useEffect } from 'react';

const REF_PARAM = 'ref';

/** Turns ?ref=CODE into a signed httpOnly cookie server-side, then cleans the URL. */
export default function ReferralCapture() {
  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get(REF_PARAM);
    if (!code) return;

    fetch('/api/referrals/capture', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    }).catch(() => undefined);

    url.searchParams.delete(REF_PARAM);
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }, []);

  return null;
}
