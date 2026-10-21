'use client';

import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useIsTwa } from '@/hooks/useIsTwa';
import {
  FEATURE_GROUPS,
  PLANS,
  featureValue,
  featuresByGroup,
  type FeatureGroup,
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
      <div className="mt-2 grid grid-cols-3 gap-2 text-center text-meta">
        {PLANS.map((plan) => (
          <p key={plan.code}>
            <span className="sr-only">{plan.name}: </span>
            <ValueCell value={featureValue(feature, plan.code)} />
          </p>
        ))}
      </div>
    </li>
  );
}

/** Los nombres de plan una sola vez por grupo (no en cada fila), fijos al hacer scroll. */
function MobilePlanHeader() {
  return (
    <div
      aria-hidden="true"
      className="sticky top-[env(safe-area-inset-top,0px)] grid grid-cols-3 gap-2 border-b border-ink bg-canvas py-2 text-center text-meta font-semibold"
    >
      {PLANS.map((plan) => <span key={plan.code}>{plan.name}</span>)}
    </div>
  );
}

function groupPanelId(group: FeatureGroup): string {
  return `plan-comparison-${FEATURE_GROUPS.indexOf(group)}`;
}

interface MobileGroupProps {
  readonly group: FeatureGroup;
  readonly open: boolean;
  readonly onToggle: (group: FeatureGroup) => void;
}

function MobileGroup({ group, open, onToggle }: MobileGroupProps) {
  const features = featuresByGroup(group);
  const panelId = groupPanelId(group);
  return (
    <section aria-label={group} className="border-b border-ink/10">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => onToggle(group)}
          className="flex w-full items-center justify-between gap-4 py-4 text-left font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60"
        >
          <span>{group}</span>
          <span className="flex items-center gap-2 text-meta font-normal text-ink/70">
            {features.length} funciones
            <ChevronDown
              size={18}
              strokeWidth={1.5}
              aria-hidden="true"
              className={`transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </span>
        </button>
      </h3>
      <div id={panelId} hidden={!open} className="pb-4">
        <MobilePlanHeader />
        <ul>
          {features.map((feature) => (
            <MobileRow key={feature.key} feature={feature} />
          ))}
        </ul>
      </div>
    </section>
  );
}

/** En móvil la comparación empieza plegada por grupos: abrir uno, o todos a la vez. */
function MobileComparison() {
  const [openGroups, setOpenGroups] = useState<ReadonlySet<FeatureGroup>>(() => new Set());
  const allOpen = openGroups.size === FEATURE_GROUPS.length;

  const toggleGroup = (group: FeatureGroup): void => {
    setOpenGroups((current) => {
      const next = new Set(current);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  };

  return (
    <div className="md:hidden">
      <button
        type="button"
        aria-expanded={allOpen}
        aria-controls={FEATURE_GROUPS.map(groupPanelId).join(' ')}
        onClick={() => setOpenGroups(allOpen ? new Set() : new Set(FEATURE_GROUPS))}
        className="mb-4 text-meta font-medium underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60"
      >
        {allOpen ? 'Ocultar comparación completa' : 'Ver comparación completa'}
      </button>
      <div className="border-t border-ink/10">
        {FEATURE_GROUPS.map((group) => (
          <MobileGroup key={group} group={group} open={openGroups.has(group)} onToggle={toggleGroup} />
        ))}
      </div>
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
