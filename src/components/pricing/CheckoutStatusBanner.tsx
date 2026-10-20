'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { Check } from 'lucide-react';
import { useIsTwa } from '@/hooks/useIsTwa';

type CheckoutStatus = 'success' | 'cancelled' | null;

const MESSAGES: Record<Exclude<CheckoutStatus, null>, string> = {
  success: 'Gracias. Tu suscripción se está activando; en unos segundos verás tu nuevo plan.',
  cancelled: 'Has cancelado el pago. No se te ha cobrado nada.',
};

function readCheckoutStatus(search: string): CheckoutStatus {
  const value = new URLSearchParams(search).get('checkout');
  return value === 'success' || value === 'cancelled' ? value : null;
}

export default function CheckoutStatusBanner() {
  const isTwa = useIsTwa();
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

  if (isTwa || !checkoutStatus) return null;

  return (
    <p role="status" className="mb-8 flex items-center justify-center gap-2 border-y border-ink/10 py-4 text-center text-meta font-medium">
      {checkoutStatus === 'success' && <Check size={18} strokeWidth={1.5} aria-hidden="true" />}
      {MESSAGES[checkoutStatus]}
    </p>
  );
}
