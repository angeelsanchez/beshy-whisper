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
          className="inline-flex rounded-full border border-app-divider bg-app-form-bg p-1"
        >
          {(Object.keys(INTERVAL_LABELS) as BillingInterval[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setInterval(key)}
              aria-pressed={interval === key}
              className={`px-4 sm:px-6 py-2 rounded-full text-sm font-semibold transition-colors ${
                interval === key
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              {INTERVAL_LABELS[key]}
            </button>
          ))}
        </div>
      </div>

      {INTERVAL_DISCOUNT[interval] && (
        <p className="text-center text-sm text-amber-500 font-medium mb-8">
          {INTERVAL_DISCOUNT[interval]}
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
        {PLANS.map((plan) => {
          const isPro = plan.code === 'pro';
          const monthlyPrice = plan.price ? monthlyEquivalent(plan.price, interval) : null;
          const totalPrice = plan.price ? plan.price[interval] : null;

          return (
            <div
              key={plan.code}
              className={`relative flex flex-col p-8 rounded-2xl border transition-transform hover:-translate-y-1 ${
                isPro
                  ? 'border-amber-400 bg-app-form-bg shadow-2xl shadow-amber-500/10 md:scale-105'
                  : 'border-app-divider bg-app-form-bg'
              }`}
            >
              {isPro && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-xs font-bold bg-gradient-to-r from-amber-400 to-orange-500 text-white">
                  Más popular
                </span>
              )}

              <h3 className="text-2xl font-bold mb-1">{plan.name}</h3>
              <p className="text-sm opacity-70 mb-6">{plan.tagline}</p>

              <div className="mb-6">
                {monthlyPrice === null || totalPrice === null ? (
                  <p className="text-4xl font-bold">0€</p>
                ) : (
                  <>
                    <p className="text-4xl font-bold">
                      {formatPrice(monthlyPrice)}€
                      <span className="text-base font-normal opacity-60">/mes</span>
                    </p>
                    {interval !== 'monthly' && (
                      <p className="text-sm opacity-60 mt-1">
                        {formatPrice(totalPrice)}€ facturado cada {interval === 'annual' ? '12 meses' : '6 meses'}
                      </p>
                    )}
                  </>
                )}
              </div>

              <ul className="flex-1 space-y-3 mb-8">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-sm">
                    <Check className="w-4 h-4 mt-0.5 shrink-0 text-amber-500" strokeWidth={2.5} />
                    <span className="opacity-90">{feature}</span>
                  </li>
                ))}
              </ul>

              <PlanCta plan={plan} interval={interval} />
            </div>
          );
        })}
      </div>

      <p className="text-center text-sm opacity-60 mt-10">
        Prueba de {TRIAL_DAYS} días de Pro sin tarjeta de crédito. Al terminar, eliges tu plan o
        sigues en Base. Cancela cuando quieras desde tu perfil.
      </p>
    </div>
  );
}
