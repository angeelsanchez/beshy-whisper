import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockGetEntitlements = vi.fn();

vi.mock('@/lib/entitlements', () => ({
  getEntitlements: (...args: unknown[]) => mockGetEntitlements(...args),
}));

vi.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: { from: vi.fn() },
}));

vi.mock('@/lib/auth-lockout', () => ({
  checkLockout: vi.fn(),
  recordLoginAttempt: vi.fn(),
}));

vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

import type { Session } from 'next-auth';
import { authOptions, isAccountCheckDue } from '../auth';
import { supabaseAdmin } from '@/lib/supabase-admin';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';

beforeEach(() => {
  vi.clearAllMocks();
});

function mockUserLookup(result: { data: unknown; error: unknown }): void {
  vi.mocked(supabaseAdmin.from).mockReturnValue({
    select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(result) }) }),
  } as never);
}

describe('deleted accounts', () => {
  it('rechecks the account at most every 5 minutes', () => {
    const now = Date.now();
    expect(isAccountCheckDue(undefined, now)).toBe(true);
    expect(isAccountCheckDue(now - 60_000, now)).toBe(false);
    expect(isAccountCheckDue(now - 5 * 60_000, now)).toBe(true);
  });

  it('revokes the token when the user no longer exists and hides the user from the session', async () => {
    mockUserLookup({ data: null, error: null });
    const token = await authOptions.callbacks!.jwt!({ token: { sub: USER_ID }, user: undefined, trigger: undefined } as never);
    expect(token.revoked).toBe(true);
    const session = await authOptions.callbacks!.session!({ session: { user: { name: 'x' }, expires: '' }, token } as never);
    expect((session as { user?: unknown }).user).toBeUndefined();
  });

  it('keeps an existing account and records the check', async () => {
    mockUserLookup({ data: { id: USER_ID }, error: null });
    const token = await authOptions.callbacks!.jwt!({ token: { sub: USER_ID }, user: undefined, trigger: undefined } as never);
    expect(token.revoked).toBeUndefined();
    expect(typeof token.accountCheckedAt).toBe('number');
  });

  it('does not revoke on a lookup error and retries later', async () => {
    mockUserLookup({ data: null, error: { message: 'down' } });
    const token = await authOptions.callbacks!.jwt!({ token: { sub: USER_ID }, user: undefined, trigger: undefined } as never);
    expect(token.revoked).toBeUndefined();
    expect(token.accountCheckedAt).toBeUndefined();
  });
});

describe('authOptions.callbacks.jwt', () => {
  it('populates plan and isFounder from entitlements on sign-in', async () => {
    mockGetEntitlements.mockResolvedValue({ planCode: 'pro', isFounder: true, status: 'active', trialEnd: null });

    const token = { sub: USER_ID };
    const user = { alias: 'BSY001', bsy_id: 'BSY001', name: 'Test', role: 'user' };

    const result = await authOptions.callbacks!.jwt!({ token, user, account: null, profile: undefined, trigger: undefined } as never);

    expect(mockGetEntitlements).toHaveBeenCalledWith(USER_ID);
    expect(result.plan).toBe('pro');
    expect(result.isFounder).toBe(true);
  });

  it('does not fetch entitlements when there is no user (subsequent requests)', async () => {
    const token = { sub: USER_ID, plan: 'plus', isFounder: false, accountCheckedAt: Date.now() };

    const result = await authOptions.callbacks!.jwt!({ token, user: undefined, account: null, profile: undefined, trigger: undefined } as never);

    expect(mockGetEntitlements).not.toHaveBeenCalled();
    expect(result.plan).toBe('plus');
  });

  it('refreshes entitlements on an explicit update({ refreshEntitlements: true })', async () => {
    mockGetEntitlements.mockResolvedValue({ planCode: 'plus', isFounder: false, status: 'active', trialEnd: null });

    const token = { sub: USER_ID, plan: 'free', isFounder: false };
    const result = await authOptions.callbacks!.jwt!({
      token,
      user: undefined,
      account: null,
      profile: undefined,
      trigger: 'update',
      session: { refreshEntitlements: true },
    } as never);

    expect(mockGetEntitlements).toHaveBeenCalledWith(USER_ID);
    expect(result.plan).toBe('plus');
  });

  it('does not refresh entitlements on an unrelated update() call', async () => {
    const token = { sub: USER_ID, plan: 'free', isFounder: false };
    await authOptions.callbacks!.jwt!({
      token,
      user: undefined,
      account: null,
      profile: undefined,
      trigger: 'update',
      session: { name: 'New Name' },
    } as never);

    expect(mockGetEntitlements).not.toHaveBeenCalled();
  });
});

describe('authOptions.callbacks.session', () => {
  it('copies plan and isFounder onto session.user, defaulting to free/false', async () => {
    const session = { user: {}, expires: '' };
    const token = { sub: USER_ID, plan: 'pro', isFounder: true };

    const result = (await authOptions.callbacks!.session!({ session, token } as never)) as Session;

    expect(result.user.plan).toBe('pro');
    expect(result.user.isFounder).toBe(true);
  });

  it('defaults to free/false when the token has no plan yet', async () => {
    const session = { user: {}, expires: '' };
    const token = { sub: USER_ID };

    const result = (await authOptions.callbacks!.session!({ session, token } as never)) as Session;

    expect(result.user.plan).toBe('free');
    expect(result.user.isFounder).toBe(false);
  });
});
