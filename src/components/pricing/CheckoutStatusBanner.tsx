'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';

type CheckoutStatus = 'success' | 'cancelled' | null;

const MESSAGES: Record<Exclude<CheckoutStatus, null>, string> = {
  success: '¡Gracias! Tu suscripción se está activando; en unos segundos verás tu nuevo plan.',
  cancelled: 'Has cancelado el pago. No se te ha cobrado nada.',
};

function readCheckoutStatus(search: string): CheckoutStatus {
  const value = new URLSearchParams(search).get('checkout');
  return value === 'success' || value === 'cancelled' ? value : null;
}

export default function CheckoutStatusBanner() {
  const { update } = useSession();
  const [checkoutStatus, setCheckoutStatus] = useState<CheckoutStatus>(null);

  useEffect(() => {
    const current = readCheckoutStatus(globalThis.location.search);
    setCheckoutStatus(current);
    if (current === 'success') {
      void update({ refreshEntitlements: true });
    }
    // update is stable across renders; run once per page load only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!checkoutStatus) return null;

  return (
    <p role="status" className="mb-8 rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 text-center text-sm">
      {MESSAGES[checkoutStatus]}
    </p>
  );
}
