import {
  PLAN_FEATURES,
  featureLine,
  featureValue,
  planHeadlines,
  type FeatureValue,
  type PlanCode,
} from '@/lib/pricing';

export type PaidPlan = Exclude<PlanCode, 'free'>;

export const MAX_UNLOCK_LINES = 4;

function sameValue(a: FeatureValue, b: FeatureValue): boolean {
  if (typeof a === 'object' && typeof b === 'object') return a.limit === b.limit;
  return a === b;
}

/** What the plan adds over Base, headline rows first, capped at `max` lines. */
export function unlockedFeatureLines(plan: PaidPlan, max: number = MAX_UNLOCK_LINES): readonly string[] {
  const upgrades = PLAN_FEATURES.filter((feature) => !sameValue(feature.base, featureValue(feature, plan))).map(
    (feature) => featureLine(feature, featureValue(feature, plan))
  );
  const headlines = planHeadlines(plan).filter((line) => upgrades.includes(line));
  return [...new Set([...headlines, ...upgrades])].slice(0, max);
}
