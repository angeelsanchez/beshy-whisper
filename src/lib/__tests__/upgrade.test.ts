import { describe, it, expect } from 'vitest';
import {
  isUpgradeRequired,
  isUpgradeRequiredBody,
  getUpgradeMessage,
  describePlanStatus,
  formatPlanDate,
  filenameFromDisposition,
  DEFAULT_UPGRADE_MESSAGE,
  DEFAULT_EXPORT_FILENAME,
  PLAN_LABELS,
  PRICING_PATH,
  getPricingHref,
  TWA_UPGRADE_MESSAGE,
  TWA_SUBSCRIPTION_NOTICE,
  TWA_PLANS_TITLE,
} from '../upgrade';

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('isUpgradeRequired', () => {
  it('detects a 403 with upgradeRequired and leaves the body readable', async () => {
    const res = json({ error: 'Solo Plus', upgradeRequired: true }, 403);
    expect(await isUpgradeRequired(res)).toBe(true);
    expect(await res.json()).toEqual({ error: 'Solo Plus', upgradeRequired: true });
  });

  it('ignores other statuses', async () => {
    expect(await isUpgradeRequired(json({ upgradeRequired: true }, 400))).toBe(false);
  });

  it('ignores a plain 403', async () => {
    expect(await isUpgradeRequired(json({ error: 'Forbidden' }, 403))).toBe(false);
  });

  it('returns false for a non-JSON body', async () => {
    expect(await isUpgradeRequired(new Response('nope', { status: 403 }))).toBe(false);
  });
});

describe('isUpgradeRequiredBody', () => {
  it.each([[null], ['x'], [{ upgradeRequired: 'true' }], [{}]])('is false for %j', body => {
    expect(isUpgradeRequiredBody(body)).toBe(false);
  });
});

describe('getUpgradeMessage', () => {
  it('uses the server message', () => {
    expect(getUpgradeMessage({ error: 'Tu plan permite 3 hábitos' })).toBe('Tu plan permite 3 hábitos');
  });

  it.each([[null], [{ error: '  ' }], [{ error: 3 }]])('falls back for %j', body => {
    expect(getUpgradeMessage(body)).toBe(DEFAULT_UPGRADE_MESSAGE);
  });
});

describe('PLAN_LABELS', () => {
  it('names the three plans', () => {
    expect(PLAN_LABELS).toEqual({ free: 'Base', plus: 'Plus', pro: 'Pro' });
  });
});

describe('describePlanStatus', () => {
  const base = {
    planCode: 'plus' as const,
    isFounder: false,
    status: 'active' as const,
    trialEnd: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
  };
  const DATE = '2026-11-03T12:00:00Z';

  it('describes founders', () => {
    expect(describePlanStatus({ ...base, planCode: 'pro', isFounder: true })).toBe('Miembro fundador: Pro de por vida');
  });

  it('describes the free plan', () => {
    expect(describePlanStatus({ ...base, planCode: 'free', status: 'none' })).toBe('Plan gratuito');
  });

  it('describes a trial', () => {
    expect(describePlanStatus({ ...base, planCode: 'pro', status: 'trialing', trialEnd: DATE })).toBe(
      `Prueba hasta el ${formatPlanDate(DATE)}`
    );
  });

  it('describes a pending cancellation', () => {
    expect(describePlanStatus({ ...base, cancelAtPeriodEnd: true, currentPeriodEnd: DATE })).toBe(
      `Se cancela el ${formatPlanDate(DATE)}`
    );
  });

  it('describes a past_due payment', () => {
    expect(describePlanStatus({ ...base, status: 'past_due' })).toBe('Pago pendiente: revisa tu método de pago');
  });

  it('describes a past_due payment without a call to action inside the TWA', () => {
    expect(describePlanStatus({ ...base, status: 'past_due' }, { isTwa: true })).toBe('Pago pendiente');
    expect(describePlanStatus({ ...base, status: 'past_due' }, { isTwa: false })).toBe(
      'Pago pendiente: revisa tu método de pago',
    );
  });

  it('describes an active plan with renewal date', () => {
    expect(describePlanStatus({ ...base, currentPeriodEnd: DATE })).toBe(`Activo · se renueva el ${formatPlanDate(DATE)}`);
  });

  it('describes an active plan without dates', () => {
    expect(describePlanStatus(base)).toBe('Activo');
  });

  it('formats dates in Spanish', () => {
    expect(formatPlanDate(DATE)).toContain('noviembre');
  });
});

describe('filenameFromDisposition', () => {
  it('extracts the filename', () => {
    expect(filenameFromDisposition('attachment; filename="datos.json"')).toBe('datos.json');
  });

  it.each([[null], ['attachment']])('falls back for %j', header => {
    expect(filenameFromDisposition(header)).toBe(DEFAULT_EXPORT_FILENAME);
  });
});

describe('getPricingHref', () => {
  it('returns the pricing path on the web', () => {
    expect(getPricingHref(false)).toBe(PRICING_PATH);
  });

  it('returns null inside the TWA', () => {
    expect(getPricingHref(true)).toBeNull();
  });
});

describe('TWA copy', () => {
  it('has neutral texts without links or prices', () => {
    for (const text of [TWA_UPGRADE_MESSAGE, TWA_SUBSCRIPTION_NOTICE, TWA_PLANS_TITLE]) {
      expect(text).not.toMatch(/https?:|www\.|\.es|€/);
    }
  });
});
