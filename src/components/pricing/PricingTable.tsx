'use client';

import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { useIsTwa } from '@/hooks/useIsTwa';
import {
  PLANS,
  formatPrice,
  formatPriceShort,
  monthlyEquivalent,
  proPremium,
  type BillingInterval,
  type Plan,
} from '@/lib/pricing';
import PlanCta from '@/components/pricing/PlanCta';
import CheckoutStatusBanner from '@/components/pricing/CheckoutStatusBanner';
import PlanComparison from '@/components/pricing/PlanComparison';
import PricingConditions from '@/components/pricing/PricingConditions';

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

const INTERVAL_PERIOD: Record<Exclude<BillingInterval, 'monthly'>, string> = {
  semiannual: '6 meses',
  annual: 'año',
};

function PlanPriceBlock({ plan, interval }: { readonly plan: Plan; readonly interval: BillingInterval }) {
  if (!plan.price) {
    return <p className="text-title font-semibold tabular-nums">0€</p>;
  }
  if (interval === 'monthly') {
    return (
      <p className="text-title font-semibold tabular-nums">
        {formatPrice(plan.price.monthly)}€
        <span className="text-meta font-normal text-ink/70">/mes</span>
      </p>
    );
  }
  return (
    <>
      <p className="text-title font-semibold tabular-nums">
        {formatPrice(plan.price[interval])}€
        <span className="text-meta font-normal text-ink/70">/{INTERVAL_PERIOD[interval]}</span>
      </p>
      <p className="text-meta text-ink/70 mt-1 tabular-nums">
        Equivale a {formatPrice(monthlyEquivalent(plan.price, interval))}€/mes, en un único pago
      </p>
    </>
  );
}

const PREMIUM_PERIOD: Record<BillingInterval, string> = {
  monthly: 'al mes',
  semiannual: 'cada 6 meses',
  annual: 'al año',
};

function ProPremiumLine({ interval }: { readonly interval: BillingInterval }) {
  const premium = proPremium(interval);
  if (premium <= 0) return null;
  return (
    <p className="mt-8 text-center text-heading font-semibold">
      Por {formatPriceShort(premium)}{'\u00A0'}€ más {PREMIUM_PERIOD[interval]}, Pro lo tiene todo.
    </p>
  );
}

function intervalFromSearch(search: string): BillingInterval | null {
  const value = new URLSearchParams(search).get('interval');
  return value === 'monthly' || value === 'semiannual' || value === 'annual' ? value : null;
}

export default function PricingTable() {
  const isTwa = useIsTwa();
  const [interval, setInterval] = useState<BillingInterval>('annual');

  useEffect(() => {
    const fromUrl = intervalFromSearch(globalThis.location.search);
    if (fromUrl) setInterval(fromUrl);
  }, []);

  if (isTwa) return null;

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
        {PLANS.map((plan, index) => {
          const isPro = plan.code === 'pro';
          const previous = index > 0 ? PLANS[index - 1] : null;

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
                <PlanPriceBlock plan={plan} interval={interval} />
              </div>

              {previous && (
                <p className="mb-3 text-meta text-ink/70">Todo lo de {previous.name}, y además:</p>
              )}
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

      <ProPremiumLine interval={interval} />
      <PlanComparison />
      <PricingConditions />
    </div>
  );
}
