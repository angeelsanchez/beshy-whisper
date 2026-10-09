'use client';

import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import {
  PLANS,
  TRIAL_DAYS,
  formatPrice,
  monthlyEquivalent,
  type BillingInterval,
} from '@/lib/pricing';
import PlanCta from '@/components/pricing/PlanCta';
import CheckoutStatusBanner from '@/components/pricing/CheckoutStatusBanner';

const INTERVAL_LABELS: Record<BillingInterval, string> = {
  monthly: 'Mensual',
  semiannual: '6 meses',
  annual: 'Anual',
};

const INTERVAL_DISCOUNT: Record<BillingInterval, string | null> = {
  monthly: null,
  semiannual: 'Ahorra frente al mensual',
  annual: 'El precio por mes más bajo',
};

function intervalFromSearch(search: string): BillingInterval | null {
  const value = new URLSearchParams(search).get('interval');
  return value === 'monthly' || value === 'semiannual' || value === 'annual' ? value : null;
}

export default function PricingTable() {
  const [interval, setInterval] = useState<BillingInterval>('annual');

  useEffect(() => {
    const fromUrl = intervalFromSearch(globalThis.location.search);
    if (fromUrl) setInterval(fromUrl);
  }, []);

  return (
    <div>
      <CheckoutStatusBanner />
      <div className="flex justify-center mb-10">
        <div
          role="group"
          aria-label="Periodo de facturación"
          className="inline-flex gap-6"
        >
          {(Object.keys(INTERVAL_LABELS) as BillingInterval[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setInterval(key)}
              aria-pressed={interval === key}
              className={`border-b-2 py-2 text-meta font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 ${
                interval === key
                  ? 'border-ink text-ink'
                  : 'border-transparent text-ink/70 hover:text-ink'
              }`}
            >
              {INTERVAL_LABELS[key]}
            </button>
          ))}
        </div>
      </div>

      {INTERVAL_DISCOUNT[interval] && (
        <p className="text-center text-meta text-ink/70 mb-8">
          {INTERVAL_DISCOUNT[interval]}
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        {PLANS.map((plan) => {
          const isPro = plan.code === 'pro';
          const monthlyPrice = plan.price ? monthlyEquivalent(plan.price, interval) : null;
          const totalPrice = plan.price ? plan.price[interval] : null;

          return (
            <div
              key={plan.code}
              className={`flex flex-col rounded-lg p-6 ${
                isPro ? 'border-2 border-ink' : 'border border-ink/10'
              }`}
            >
              {isPro && <p className="mb-2 text-meta font-semibold">Recomendado</p>}

              <h3 className="text-heading font-semibold mb-1">{plan.name}</h3>
              <p className="text-meta text-ink/70 mb-6">{plan.tagline}</p>

              <div className="mb-6">
                {monthlyPrice === null || totalPrice === null ? (
                  <p className="text-title font-semibold tabular-nums">0€</p>
                ) : (
                  <>
                    <p className="text-title font-semibold tabular-nums">
                      {formatPrice(monthlyPrice)}€
                      <span className="text-meta font-normal text-ink/60">/mes</span>
                    </p>
                    {interval !== 'monthly' && (
                      <p className="text-meta text-ink/60 mt-1 tabular-nums">
                        {formatPrice(totalPrice)}€ facturado cada {interval === 'annual' ? '12 meses' : '6 meses'}
                      </p>
                    )}
                  </>
                )}
              </div>

              <ul className="flex-1 space-y-3 mb-8">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-meta">
                    <Check size={18} strokeWidth={1.5} className="shrink-0" aria-hidden="true" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <PlanCta plan={plan} interval={interval} />
            </div>
          );
        })}
      </div>

      <p className="text-center text-meta text-ink/60 mt-1 tabular-nums0">
        Prueba de {TRIAL_DAYS} días de Pro sin tarjeta de crédito. Al terminar, eliges tu plan o
        sigues en Base. Cancela cuando quieras desde tu perfil.
      </p>
    </div>
  );
}
