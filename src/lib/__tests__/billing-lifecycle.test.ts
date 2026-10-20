import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { PlanCode } from '@/lib/pricing';

interface QueryCall {
  readonly table: string;
  readonly method: string;
  readonly args: readonly unknown[];
}

const db = vi.hoisted(() => ({
  queue: [] as Array<{ data: unknown; error: unknown }>,
  calls: [] as QueryCall[],
}));

const mockLogger = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }));
const mockTrack = vi.hoisted(() => vi.fn());
const mockSendPushToUser = vi.hoisted(() => vi.fn());
const mockSendPushToUserIfEnabled = vi.hoisted(() => vi.fn());

vi.mock('@/lib/logger', () => ({ logger: mockLogger }));
vi.mock('@/lib/product-events', () => ({ track: mockTrack }));
vi.mock('@/lib/push-notify', () => ({
  sendPushToUser: mockSendPushToUser,
  sendPushToUserIfEnabled: mockSendPushToUserIfEnabled,
}));

const mockStripeRetrieve = vi.hoisted(() => vi.fn());
const mockGetStripeClient = vi.hoisted(() => vi.fn());
vi.mock('@/lib/stripe', () => ({ getStripeClient: mockGetStripeClient }));

vi.mock('@/lib/supabase-admin', () => {
  const METHODS = ['select', 'insert', 'update', 'eq', 'is', 'not', 'gt', 'lte', 'limit', 'or', 'maybeSingle'];
  function builder(table: string): Record<string, unknown> {
    const b: Record<string, unknown> = {};
    for (const method of METHODS) {
      b[method] = (...args: unknown[]) => {
        db.calls.push({ table, method, args });
        return b;
      };
    }
    b.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
      Promise.resolve(db.queue.shift() ?? { data: null, error: null }).then(resolve, reject);
    return b;
  }
  return { supabaseAdmin: { from: (table: string) => builder(table) } };
});

import {
  verifyCronAuthorization,
  isLegallyRequiredNotification,
  dispatchBillingPush,
  sendBillingNotice,
  TRIAL_EXPIRED_COPY,
  daysUntil,
  buildTrialEndingCopy,
  formatBillingDate,
  parseBillingInterval,
  resolveRenewalAmount,
  fetchSubscriptionAmount,
  buildRenewalCopy,
  RENEWAL_CANCEL_SENTENCE,
  expireEndedTrials,
  notifyEndingTrials,
  processTrialLifecycle,
  needsRenewalNotice,
  sendRenewalReminders,
  BILLING_CRON_BATCH_LIMIT,
} from '../billing-lifecycle';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';
const NOW = new Date('2026-10-14T08:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;
const PAYLOAD = { title: 't', body: 'b', tag: 'x' };

function queue(...responses: Array<{ data: unknown; error?: unknown }>): void {
  for (const r of responses) db.queue.push({ data: r.data, error: r.error ?? null });
}

function callsOf(method: string): QueryCall[] {
  return db.calls.filter((c) => c.method === method);
}

function insertedNotifications(): Array<Record<string, unknown>> {
  return callsOf('insert').map((c) => c.args[0] as Record<string, unknown>);
}

beforeEach(() => {
  vi.clearAllMocks();
  db.queue.length = 0;
  db.calls.length = 0;
  mockSendPushToUser.mockResolvedValue(true);
  mockSendPushToUserIfEnabled.mockResolvedValue(true);
});

describe('verifyCronAuthorization', () => {
  it('is misconfigured without a secret', () => {
    expect(verifyCronAuthorization('Bearer abc', undefined)).toBe('misconfigured');
    expect(verifyCronAuthorization('Bearer abc', '')).toBe('misconfigured');
  });

  it.each([[null], [''], ['abc'], ['Basic abc'], ['Bearer '], ['Bearer wrong']])('rejects header %s', (header) => {
    expect(verifyCronAuthorization(header, 'abc')).toBe('unauthorized');
  });

  it('accepts the exact bearer secret', () => {
    expect(verifyCronAuthorization('Bearer abc', 'abc')).toBe('ok');
  });
});

describe('legally required notifications', () => {
  it('flags billing types only', () => {
    expect(isLegallyRequiredNotification('billing_trial')).toBe(true);
    expect(isLegallyRequiredNotification('billing_renewal')).toBe(true);
    expect(isLegallyRequiredNotification('like')).toBe(false);
  });

  it('bypasses user preferences for legally required types', async () => {
    expect(await dispatchBillingPush(USER_ID, PAYLOAD, 'billing_renewal')).toBe(true);
    expect(mockSendPushToUser).toHaveBeenCalledWith(USER_ID, PAYLOAD);
    expect(mockSendPushToUserIfEnabled).not.toHaveBeenCalled();
  });

  it('keeps respecting preferences for any other type', async () => {
    mockSendPushToUserIfEnabled.mockResolvedValueOnce(false);
    expect(await dispatchBillingPush(USER_ID, PAYLOAD, 'like')).toBe(false);
    expect(mockSendPushToUserIfEnabled).toHaveBeenCalledWith(USER_ID, PAYLOAD, 'like');
    expect(mockSendPushToUser).not.toHaveBeenCalled();
  });
});

describe('sendBillingNotice', () => {
  const input = { userId: USER_ID, type: 'billing_trial' as const, title: 'T', body: 'B', data: { notice: 'n' } };

  it('stores the in-app notification and pushes without checking preferences', async () => {
    queue({ data: null });
    expect(await sendBillingNotice(input)).toBe(true);
    expect(insertedNotifications()[0]).toMatchObject({
      user_id: USER_ID,
      type: 'billing_trial',
      title: 'T',
      body: 'B',
      data: { url: '/profile', type: 'billing_trial', notice: 'n' },
    });
    expect(mockSendPushToUser).toHaveBeenCalledWith(USER_ID, expect.objectContaining({ tag: 'billing_trial-notification' }));
  });

  it('returns false and logs when the in-app insert fails, but still pushes', async () => {
    queue({ data: null, error: { message: 'boom' } });
    expect(await sendBillingNotice(input)).toBe(false);
    expect(mockLogger.error).toHaveBeenCalledWith('Error logging billing notice', expect.objectContaining({ userId: USER_ID }));
    expect(mockSendPushToUser).toHaveBeenCalled();
  });
});

describe('copy helpers', () => {
  it('daysUntil rounds up partial days', () => {
    expect(daysUntil(new Date(NOW.getTime() + 2.2 * DAY_MS).toISOString(), NOW)).toBe(3);
  });

  it('builds the trial ending copy', () => {
    expect(buildTrialEndingCopy(3).title).toBe('Tu prueba de Pro termina en 3 días');
    expect(buildTrialEndingCopy(1).title).toBe('Tu prueba de Pro termina mañana');
    expect(buildTrialEndingCopy(0).title).toBe('Tu prueba de Pro termina mañana');
    expect(buildTrialEndingCopy(2).body).toContain('no se te cobrará nada');
  });

  it('has the agreed trial expired copy', () => {
    expect(TRIAL_EXPIRED_COPY.body).toBe(
      'Tu prueba de Pro ha terminado. Sigues en Base con todo lo esencial; elige un plan cuando quieras.'
    );
  });

  it('formats dates in Spanish, Madrid time', () => {
    expect(formatBillingDate('2026-11-15T10:00:00Z')).toBe('15 de noviembre de 2026');
    expect(formatBillingDate('2026-11-15T23:30:00Z')).toBe('16 de noviembre de 2026');
  });

  it('parses billing intervals', () => {
    expect(parseBillingInterval('annual')).toBe('annual');
    expect(parseBillingInterval('weekly')).toBeNull();
    expect(parseBillingInterval(null)).toBeNull();
  });

  it('prefers the real Stripe price of the subscription (grandfathered amounts)', async () => {
    mockGetStripeClient.mockReturnValue({ subscriptions: { retrieve: mockStripeRetrieve } });
    mockStripeRetrieve.mockResolvedValueOnce({ items: { data: [{ price: { unit_amount: 6999 } }] } });
    expect(await fetchSubscriptionAmount('sub_1')).toBe(69.99);
    mockStripeRetrieve.mockRejectedValueOnce(new Error('boom'));
    expect(await fetchSubscriptionAmount('sub_1')).toBeNull();
    mockStripeRetrieve.mockResolvedValueOnce({ items: { data: [] } });
    expect(await fetchSubscriptionAmount('sub_1')).toBeNull();
    expect(await fetchSubscriptionAmount(null)).toBeNull();
    mockGetStripeClient.mockReturnValue(null);
    expect(await fetchSubscriptionAmount('sub_1')).toBeNull();
    const copy = buildRenewalCopy({ planCode: 'pro', interval: 'annual', renewalDate: '2026-11-15T10:00:00Z', amount: 69.99 });
    expect(copy.body).toContain('69,99 €');
  });

  it('resolves the renewal amount from pricing', () => {
    expect(resolveRenewalAmount('plus', 'annual')).toBe(39.99);
    expect(resolveRenewalAmount('pro', 'monthly')).toBe(6.99);
    expect(resolveRenewalAmount('pro', null)).toBeNull();
    expect(resolveRenewalAmount('free', 'monthly')).toBeNull();
    expect(resolveRenewalAmount('gold' as PlanCode, 'monthly')).toBeNull();
  });

  it('builds the legal renewal copy with date, amount and cancel sentence', () => {
    const copy = buildRenewalCopy({ planCode: 'plus', interval: 'semiannual', renewalDate: '2026-10-30T10:00:00Z' });
    expect(copy.title).toBe('Tu suscripción a Plus se renueva el 30 de octubre de 2026');
    expect(copy.body).toContain('29,99 € (IVA incluido) por seis meses más de Plus');
    expect(copy.body).toContain('cancela antes de esa fecha');
    expect(copy.body).toContain(RENEWAL_CANCEL_SENTENCE);
    expect(RENEWAL_CANCEL_SENTENCE).toBe('Puedes cancelar cuando quieras desde tu perfil → Suscripción.');
  });

  it('falls back to a generic amount when the interval is unknown', () => {
    const copy = buildRenewalCopy({ planCode: 'pro', interval: null, renewalDate: '2026-10-30T10:00:00Z' });
    expect(copy.body).toContain('el importe vigente de tu plan Pro');
  });

  it('falls back to the plan code when the plan is unknown', () => {
    const copy = buildRenewalCopy({ planCode: 'gold' as PlanCode, interval: 'monthly', renewalDate: '2026-10-30T10:00:00Z' });
    expect(copy.title).toContain('gold');
  });
});

const TRIAL_ROW = { id: 'sub-1', user_id: USER_ID, trial_end: '2026-10-13T08:00:00.000Z' };

describe('expireEndedTrials', () => {
  it('downgrades to Base, tracks and notifies a claimed trial', async () => {
    queue({ data: [TRIAL_ROW] }, { data: [{ id: 'sub-1' }] }, { data: null });
    expect(await expireEndedTrials(NOW)).toBe(1);

    expect(callsOf('lte')[0].args).toEqual(['trial_end', NOW.toISOString()]);
    expect(callsOf('limit')[0].args).toEqual([BILLING_CRON_BATCH_LIMIT]);
    expect(callsOf('update')[0].args[0]).toEqual({
      status: 'canceled',
      plan_code: 'free',
      trial_expired_notified_at: NOW.toISOString(),
      updated_at: NOW.toISOString(),
    });
    expect(mockTrack).toHaveBeenCalledWith(USER_ID, 'trial_expired', { trialEnd: TRIAL_ROW.trial_end });
    expect(insertedNotifications()[0]).toMatchObject({ type: 'billing_trial', body: TRIAL_EXPIRED_COPY.body });
  });

  it('does not notify twice when the conditional update matches nothing (idempotent)', async () => {
    queue({ data: [TRIAL_ROW] }, { data: [] });
    expect(await expireEndedTrials(NOW)).toBe(0);
    expect(mockTrack).not.toHaveBeenCalled();
    expect(insertedNotifications()).toHaveLength(0);
  });

  it('treats a null update result as not claimed', async () => {
    queue({ data: [TRIAL_ROW] }, { data: null });
    expect(await expireEndedTrials(NOW)).toBe(0);
  });

  it('logs and skips when the update errors', async () => {
    queue({ data: [TRIAL_ROW] }, { data: null, error: { message: 'boom' } });
    expect(await expireEndedTrials(NOW)).toBe(0);
    expect(mockLogger.error).toHaveBeenCalledWith('Error expiring trial', expect.objectContaining({ userId: USER_ID }));
  });

  it('returns 0 and logs when the query fails', async () => {
    queue({ data: null, error: { message: 'down' } });
    expect(await expireEndedTrials(NOW)).toBe(0);
    expect(mockLogger.error).toHaveBeenCalledWith('Error fetching ended trials', { detail: 'down' });
  });

  it('handles a null result set', async () => {
    queue({ data: null });
    expect(await expireEndedTrials(NOW)).toBe(0);
  });
});

const ENDING_ROW = { id: 'sub-2', user_id: USER_ID, trial_end: new Date(NOW.getTime() + 3 * DAY_MS).toISOString() };

describe('notifyEndingTrials', () => {
  it('claims and sends the 3-day notice once', async () => {
    queue({ data: [ENDING_ROW] }, { data: [{ id: 'sub-2' }] }, { data: null });
    expect(await notifyEndingTrials(NOW)).toBe(1);

    expect(callsOf('gt')[0].args).toEqual(['trial_end', NOW.toISOString()]);
    expect(callsOf('lte')[0].args).toEqual(['trial_end', ENDING_ROW.trial_end]);
    expect(callsOf('update')[0].args[0]).toEqual({ trial_ending_notified_at: NOW.toISOString() });
    expect(callsOf('is').map((c) => c.args)).toContainEqual(['trial_ending_notified_at', null]);
    expect(insertedNotifications()[0]).toMatchObject({
      type: 'billing_trial',
      title: 'Tu prueba de Pro termina en 3 días',
      data: expect.objectContaining({ notice: 'trial_ending', trial_end: ENDING_ROW.trial_end }),
    });
  });

  it('skips a row already claimed by another run', async () => {
    queue({ data: [ENDING_ROW] }, { data: [] });
    expect(await notifyEndingTrials(NOW)).toBe(0);
    expect(insertedNotifications()).toHaveLength(0);
  });

  it('treats a null claim result as not claimed', async () => {
    queue({ data: [ENDING_ROW] }, { data: null });
    expect(await notifyEndingTrials(NOW)).toBe(0);
  });

  it('does not count a notice whose in-app insert failed', async () => {
    queue({ data: [ENDING_ROW] }, { data: [{ id: 'sub-2' }] }, { data: null, error: { message: 'x' } });
    expect(await notifyEndingTrials(NOW)).toBe(0);
  });

  it('logs claim errors', async () => {
    queue({ data: [ENDING_ROW] }, { data: null, error: { message: 'boom' } });
    expect(await notifyEndingTrials(NOW)).toBe(0);
    expect(mockLogger.error).toHaveBeenCalledWith('Error claiming trial ending notice', expect.objectContaining({ userId: USER_ID }));
  });

  it('returns 0 and logs when the query fails', async () => {
    queue({ data: null, error: { message: 'down' } });
    expect(await notifyEndingTrials(NOW)).toBe(0);
    expect(mockLogger.error).toHaveBeenCalledWith('Error fetching ending trials', { detail: 'down' });
  });

  it('handles a null result set', async () => {
    queue({ data: null });
    expect(await notifyEndingTrials(NOW)).toBe(0);
  });
});

describe('processTrialLifecycle', () => {
  it('runs expiry and ending notices with the current time by default', async () => {
    queue({ data: [] }, { data: [] });
    expect(await processTrialLifecycle()).toEqual({ expired: 0, endingNotified: 0 });
    expect(mockLogger.info).toHaveBeenCalledWith('Trial lifecycle processed', { expired: 0, endingNotified: 0 });
  });
});

const PERIOD_END = new Date(NOW.getTime() + 15.5 * DAY_MS).toISOString();
const RENEWAL_ROW = {
  id: 'sub-3',
  user_id: USER_ID,
  plan_code: 'pro',
  interval: 'annual',
  current_period_end: PERIOD_END,
  renewal_notified_period_end: null,
};

describe('needsRenewalNotice', () => {
  it('is true when never notified or notified for another period', () => {
    expect(needsRenewalNotice({ current_period_end: PERIOD_END, renewal_notified_period_end: null })).toBe(true);
    expect(needsRenewalNotice({ current_period_end: PERIOD_END, renewal_notified_period_end: '2025-10-30T00:00:00Z' })).toBe(true);
  });

  it('is false for the same instant even if formatted differently', () => {
    expect(needsRenewalNotice({
      current_period_end: '2026-10-30T10:00:00.000Z',
      renewal_notified_period_end: '2026-10-30T10:00:00+00:00',
    })).toBe(false);
  });
});

describe('sendRenewalReminders', () => {
  it('queries the 16-day window of active, non-cancelling Stripe subscriptions', async () => {
    queue({ data: [] });
    await sendRenewalReminders(NOW);
    expect(callsOf('eq').map((c) => c.args)).toEqual(expect.arrayContaining([
      ['status', 'active'],
      ['cancel_at_period_end', false],
    ]));
    expect(callsOf('not')[0].args).toEqual(['stripe_subscription_id', 'is', null]);
    expect(callsOf('gt')[0].args).toEqual(['current_period_end', NOW.toISOString()]);
    expect(callsOf('lte')[0].args).toEqual(['current_period_end', new Date(NOW.getTime() + 16 * DAY_MS).toISOString()]);
  });

  it('claims the period and sends the legal notice with date and amount', async () => {
    queue({ data: [RENEWAL_ROW] }, { data: [{ id: 'sub-3' }] }, { data: null });
    expect(await sendRenewalReminders(NOW)).toBe(1);

    expect(callsOf('update')[0].args[0]).toEqual({ renewal_notified_period_end: PERIOD_END });
    expect(callsOf('is').map((c) => c.args)).toContainEqual(['renewal_notified_period_end', null]);
    const notice = insertedNotifications()[0];
    expect(notice).toMatchObject({ type: 'billing_renewal' });
    expect(notice.body).toContain('44,99 €');
    expect(notice.body).toContain(RENEWAL_CANCEL_SENTENCE);
    expect(mockSendPushToUser).toHaveBeenCalled();
    expect(mockSendPushToUserIfEnabled).not.toHaveBeenCalled();
  });

  it('guards the claim with the previous period when one was notified before', async () => {
    const previous = '2025-10-30T10:00:00.000Z';
    queue({ data: [{ ...RENEWAL_ROW, renewal_notified_period_end: previous }] }, { data: [{ id: 'sub-3' }] }, { data: null });
    expect(await sendRenewalReminders(NOW)).toBe(1);
    expect(callsOf('eq').map((c) => c.args)).toContainEqual(['renewal_notified_period_end', previous]);
  });

  it('skips rows already notified for this period (idempotent)', async () => {
    queue({ data: [{ ...RENEWAL_ROW, renewal_notified_period_end: PERIOD_END }] });
    expect(await sendRenewalReminders(NOW)).toBe(0);
    expect(callsOf('update')).toHaveLength(0);
  });

  it('skips when the claim matches nothing', async () => {
    queue({ data: [RENEWAL_ROW] }, { data: [] });
    expect(await sendRenewalReminders(NOW)).toBe(0);
    expect(insertedNotifications()).toHaveLength(0);
  });

  it('treats a null claim result as not claimed', async () => {
    queue({ data: [RENEWAL_ROW] }, { data: null });
    expect(await sendRenewalReminders(NOW)).toBe(0);
  });

  it('logs claim errors', async () => {
    queue({ data: [RENEWAL_ROW] }, { data: null, error: { message: 'boom' } });
    expect(await sendRenewalReminders(NOW)).toBe(0);
    expect(mockLogger.error).toHaveBeenCalledWith('Error claiming renewal notice', expect.objectContaining({ userId: USER_ID }));
  });

  it('ignores rows whose plan is not a paid plan', async () => {
    queue({ data: [{ ...RENEWAL_ROW, plan_code: 'free' }] });
    expect(await sendRenewalReminders(NOW)).toBe(0);
    expect(callsOf('update')).toHaveLength(0);
  });

  it('still sends, without amount, when the interval is unknown', async () => {
    queue({ data: [{ ...RENEWAL_ROW, interval: null }] }, { data: [{ id: 'sub-3' }] }, { data: null });
    expect(await sendRenewalReminders(NOW)).toBe(1);
    expect(mockLogger.warn).toHaveBeenCalledWith('Renewal notice without amount: subscription interval unknown', { subscriptionId: 'sub-3' });
    expect(insertedNotifications()[0].body).toContain('el importe vigente de tu plan Pro');
  });

  it('returns 0 and logs when the query fails', async () => {
    queue({ data: null, error: { message: 'down' } });
    expect(await sendRenewalReminders(NOW)).toBe(0);
    expect(mockLogger.error).toHaveBeenCalledWith('Error fetching subscriptions for renewal notices', { detail: 'down' });
  });

  it('uses the current time by default and handles a null result set', async () => {
    queue({ data: null });
    expect(await sendRenewalReminders()).toBe(0);
    expect(mockLogger.info).toHaveBeenCalledWith('Renewal reminders processed', { sent: 0 });
  });
});
