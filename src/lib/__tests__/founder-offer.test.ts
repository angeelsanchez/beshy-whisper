import { describe, it, expect, vi, beforeEach } from 'vitest';

interface QueryResult {
  data: unknown;
  error: { message: string } | null;
}

const { mockFrom, mockLoggerError, state } = vi.hoisted(() => {
  const state = {
    config: { data: [] as unknown[] | null, error: null as { message: string } | null },
    count: { count: 0 as number | null, error: null as { message: string } | null },
    subscription: { data: null, error: null } as QueryResult,
    founder: { data: null, error: null } as QueryResult,
  };
  const single = (result: () => QueryResult) => ({
    eq: vi.fn(() => ({ maybeSingle: vi.fn(() => Promise.resolve(result())) })),
  });
  const mockFrom = vi.fn((table: string) => {
    if (table === 'app_config') {
      return { select: vi.fn(() => ({ in: vi.fn(() => Promise.resolve(state.config)) })) };
    }
    if (table === 'subscriptions') {
      return { select: vi.fn(() => single(() => state.subscription)) };
    }
    return {
      select: vi.fn((_columns: string, options?: { head?: boolean }) =>
        options?.head ? Promise.resolve(state.count) : single(() => state.founder),
      ),
    };
  });
  return { mockFrom, mockLoggerError: vi.fn(), state };
});

vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: mockFrom } }));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), error: mockLoggerError, warn: vi.fn() } }));

import { getFounderOffer, getFoundersStatus } from '../founder-offer';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';

beforeEach(() => {
  vi.clearAllMocks();
  state.config = {
    data: [
      { key: 'founders_cap', value: 25 },
      { key: 'founders_enabled', value: true },
    ],
    error: null,
  };
  state.count = { count: 5, error: null };
  state.subscription = { data: null, error: null };
  state.founder = { data: null, error: null };
});

describe('getFoundersStatus', () => {
  it('combines the config with the founders count', async () => {
    expect(await getFoundersStatus()).toEqual({ cap: 25, claimed: 5, enabled: true });
  });

  it('defaults missing config and count', async () => {
    state.config = { data: null, error: null };
    state.count = { count: null, error: null };
    expect(await getFoundersStatus()).toEqual({ cap: 25, claimed: 0, enabled: false });
  });

  it('returns null and logs when a read fails', async () => {
    state.config = { data: null, error: { message: 'config down' } };
    expect(await getFoundersStatus()).toBeNull();
    state.config = { data: [], error: null };
    state.count = { count: null, error: { message: 'count down' } };
    expect(await getFoundersStatus()).toBeNull();
    expect(mockLoggerError).toHaveBeenCalledTimes(2);
  });
});

describe('getFounderOffer', () => {
  it('offers the remaining slots to a user who is not activated yet', async () => {
    expect(await getFounderOffer(USER_ID)).toEqual({ remaining: 20 });
  });

  it('does not apply once the user has a subscription row (activated, trial or paid)', async () => {
    state.subscription = { data: { user_id: USER_ID }, error: null };
    expect(await getFounderOffer(USER_ID)).toBeNull();
  });

  it('does not apply to someone who is already a founder', async () => {
    state.founder = { data: { user_id: USER_ID }, error: null };
    expect(await getFounderOffer(USER_ID)).toBeNull();
  });

  it('does not apply when the programme is off or full', async () => {
    state.config = { data: [{ key: 'founders_cap', value: 25 }, { key: 'founders_enabled', value: false }], error: null };
    expect(await getFounderOffer(USER_ID)).toBeNull();

    state.config = { data: [{ key: 'founders_cap', value: 5 }, { key: 'founders_enabled', value: true }], error: null };
    expect(await getFounderOffer(USER_ID)).toBeNull();
  });

  it('does not apply when the founders status cannot be read', async () => {
    state.count = { count: null, error: { message: 'down' } };
    expect(await getFounderOffer(USER_ID)).toBeNull();
  });

  it('fails open (no offer) and logs when the eligibility reads fail', async () => {
    state.subscription = { data: null, error: { message: 'subs down' } };
    expect(await getFounderOffer(USER_ID)).toBeNull();
    state.subscription = { data: null, error: null };
    state.founder = { data: null, error: { message: 'founders down' } };
    expect(await getFounderOffer(USER_ID)).toBeNull();
    expect(mockLoggerError).toHaveBeenCalledWith('Error checking founder offer eligibility', {
      userId: USER_ID,
      detail: 'founders down',
    });
  });
});
