import { describe, it, expect, vi, beforeEach } from 'vitest';

const store = vi.hoisted(() => ({
  claimNudge: vi.fn(),
  getFrogsForUsersOnDate: vi.fn(),
  listEnabledNudgeSettings: vi.fn(),
  releaseNudge: vi.fn(),
}));
const mocks = vi.hoisted(() => ({
  requireMinPlan: vi.fn(),
  sendPushToUserIfEnabled: vi.fn(),
  getBatchUserPreferences: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/frogs-store', () => store);
vi.mock('@/lib/entitlements', () => ({ requireMinPlan: mocks.requireMinPlan }));
vi.mock('@/lib/push-notify', () => ({ sendPushToUserIfEnabled: mocks.sendPushToUserIfEnabled }));
vi.mock('@/lib/notification-preferences', async () => {
  const actual = await vi.importActual<typeof import('@/lib/notification-preferences')>('@/lib/notification-preferences');
  return { isNotificationEnabled: actual.isNotificationEnabled, getBatchUserPreferences: mocks.getBatchUserPreferences };
});
vi.mock('@/lib/logger', () => ({ logger: mocks.logger }));
vi.mock('@/utils/date-helpers', () => ({ getTodayDate: () => '2026-10-20' }));

import { sendFrogNudges } from '@/lib/frog-nudges';

const AT_0810 = new Date(2026, 9, 20, 8, 10);
const setting = (user: string, overrides: Record<string, unknown> = {}) => ({
  user_id: user, nudge_enabled: true, nudge_time: '08:00', last_nudged_on: '2026-10-19', ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireMinPlan.mockResolvedValue(true);
  mocks.sendPushToUserIfEnabled.mockResolvedValue(true);
  mocks.getBatchUserPreferences.mockResolvedValue(new Map());
  store.claimNudge.mockResolvedValue(true);
  store.getFrogsForUsersOnDate.mockResolvedValue(new Map());
});

describe('sendFrogNudges', () => {
  it('does nothing when nobody is due', async () => {
    store.listEnabledNudgeSettings.mockResolvedValue([
      setting('a', { nudge_time: null }),
      setting('b', { last_nudged_on: '2026-10-20' }),
      setting('c', { nudge_time: '09:00' }),
    ]);
    expect(await sendFrogNudges(AT_0810)).toEqual({ candidates: 0, sent: 0 });
    expect(store.getFrogsForUsersOnDate).not.toHaveBeenCalled();
  });

  it('sends the first step for a pending frog and a gentle prompt without one', async () => {
    store.listEnabledNudgeSettings.mockResolvedValue([setting('a'), setting('b', { last_nudged_on: null })]);
    store.getFrogsForUsersOnDate.mockResolvedValue(new Map([['a', { status: 'pending', first_step: 'Abre el PDF' }]]));
    expect(await sendFrogNudges(AT_0810)).toEqual({ candidates: 2, sent: 2 });
    expect(mocks.sendPushToUserIfEnabled).toHaveBeenCalledWith(
      'a',
      expect.objectContaining({ title: 'Tu sapo de hoy', body: 'Abre el PDF (2 min)', tag: 'frog-nudge', data: { url: '/sapo', type: 'frog_nudge' } }),
      'frog_nudge'
    );
    expect(mocks.sendPushToUserIfEnabled).toHaveBeenCalledWith('b', expect.objectContaining({ title: '¿Cuál es tu sapo hoy?' }), 'frog_nudge');
    expect(store.claimNudge).toHaveBeenCalledWith('b', '2026-10-20', null);
  });

  it('skips started frogs, disabled preferences, non-Plus users and lost claims', async () => {
    store.listEnabledNudgeSettings.mockResolvedValue([setting('started'), setting('muted'), setting('base'), setting('raced')]);
    store.getFrogsForUsersOnDate.mockResolvedValue(new Map([['started', { status: 'first_step', first_step: 'x' }]]));
    mocks.getBatchUserPreferences.mockResolvedValue(new Map([['muted', { frog_nudge: false }]]));
    mocks.requireMinPlan.mockImplementation(async (user: string) => user !== 'base');
    store.claimNudge.mockImplementation(async (user: string) => user !== 'raced');
    expect(await sendFrogNudges(AT_0810)).toEqual({ candidates: 4, sent: 0 });
    expect(mocks.sendPushToUserIfEnabled).not.toHaveBeenCalled();
  });

  it('releases the claim when the push is not delivered so a later run retries', async () => {
    store.listEnabledNudgeSettings.mockResolvedValue([setting('a')]);
    mocks.sendPushToUserIfEnabled.mockResolvedValue(false);
    expect(await sendFrogNudges(AT_0810)).toEqual({ candidates: 1, sent: 0 });
    expect(store.releaseNudge).toHaveBeenCalledWith('a', '2026-10-19');
  });

  it('logs per-user failures and keeps going', async () => {
    store.listEnabledNudgeSettings.mockResolvedValue([setting('a'), setting('b')]);
    store.claimNudge.mockRejectedValueOnce(new Error('db')).mockResolvedValueOnce(true);
    expect(await sendFrogNudges(AT_0810)).toEqual({ candidates: 2, sent: 1 });
    store.claimNudge.mockRejectedValueOnce('raw');
    store.listEnabledNudgeSettings.mockResolvedValue([setting('c')]);
    await sendFrogNudges(AT_0810);
    expect(mocks.logger.error).toHaveBeenCalledTimes(2);
  });

  it('uses the current time by default', async () => {
    store.listEnabledNudgeSettings.mockResolvedValue([]);
    expect(await sendFrogNudges()).toEqual({ candidates: 0, sent: 0 });
  });
});
