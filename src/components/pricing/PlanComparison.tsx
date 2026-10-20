'use client';

import { Check } from 'lucide-react';
import { useIsTwa } from '@/hooks/useIsTwa';
import {
  FEATURE_GROUPS,
  PLANS,
  featureValue,
  featuresByGroup,
  type FeatureValue,
  type PlanFeature,
} from '@/lib/pricing';

function ValueCell({ value }: { readonly value: FeatureValue }) {
  if (value === 'included') {
    return (
      <>
        <Check size={18} strokeWidth={1.5} aria-hidden="true" className="inline-block" />
        <span className="sr-only">Incluido</span>
      </>
    );
  }
  if (value === 'excluded') {
    return (
      <>
        <span aria-hidden="true" className="text-ink/60">—</span>
        <span className="sr-only">No incluido</span>
      </>
    );
  }
  return <span className="tabular-nums">{value.limit}</span>;
}

function MobileRow({ feature }: { readonly feature: PlanFeature }) {
  return (
    <li className="border-b border-ink/10 py-3">
      <p className="text-meta">{feature.label}</p>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-meta">
        {PLANS.map((plan) => (
          <div key={plan.code}>
            <dt className="text-ink/60">{plan.name}</dt>
            <dd className="mt-0.5"><ValueCell value={featureValue(feature, plan.code)} /></dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

function MobileComparison() {
  return (
    <div className="md:hidden space-y-8">
      {FEATURE_GROUPS.map((group) => (
        <section key={group} aria-label={group}>
          <h3 className="border-b border-ink/10 pb-2 font-semibold">{group}</h3>
          <ul>
            {featuresByGroup(group).map((feature) => (
              <MobileRow key={feature.key} feature={feature} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function DesktopComparison() {
  return (
    <div className="hidden md:block overflow-x-auto">
      <table className="w-full text-left text-meta">
        <caption className="sr-only">Qué incluye cada plan</caption>
        <thead>
          <tr className="border-b border-ink">
            <th scope="col" className="py-3 pr-4 font-medium text-ink/70">Función</th>
            {PLANS.map((plan) => (
              <th key={plan.code} scope="col" className="w-32 py-3 px-4 text-center font-semibold">{plan.name}</th>
            ))}
          </tr>
        </thead>
        {FEATURE_GROUPS.map((group) => (
          <tbody key={group}>
            <tr>
              <th scope="colgroup" colSpan={PLANS.length + 1} className="pt-6 pb-2 font-semibold border-b border-ink/10">
                {group}
              </th>
            </tr>
            {featuresByGroup(group).map((feature) => (
              <tr key={feature.key} className="border-b border-ink/10">
                <th scope="row" className="py-3 pr-4 font-normal">{feature.label}</th>
                {PLANS.map((plan) => (
                  <td key={plan.code} className="py-3 px-4 text-center">
                    <ValueCell value={featureValue(feature, plan.code)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

export default function PlanComparison() {
  if (useIsTwa()) return null;

  return (
    <section aria-labelledby="plan-comparison-title" className="mt-16">
      <h2 id="plan-comparison-title" className="text-heading font-semibold mb-6">Qué incluye cada plan</h2>
      <MobileComparison />
      <DesktopComparison />
    </section>
  );
}
