import { describe, it, expect, vi, beforeEach } from 'vitest';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';

const { db, mockRemove, mockGetStripeClient, mockCancel, mockLogger } = vi.hoisted(() => ({
  db: { current: null as unknown as ReturnType<typeof import('@/__tests__/mocks/supabase-chain').createSupabaseChainMock> },
  mockRemove: vi.fn(),
  mockGetStripeClient: vi.fn(),
  mockCancel: vi.fn(),
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: {
    from: (table: string) => db.current.from(table),
    storage: { from: () => ({ remove: mockRemove }) },
  },
}));
vi.mock('@/lib/stripe', () => ({ getStripeClient: mockGetStripeClient }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import { createSupabaseChainMock } from '@/__tests__/mocks/supabase-chain';
import {
  AccountDeletionError,
  cancelLiveSubscription,
  deleteAccountSchema,
  deleteUserAccount,
  getDeletableAccount,
  verifyAccountPassword,
} from '../account-deletion';

const USER = 'user-1';
const ACCOUNT_ROW = { id: USER, email: 'Ana@Example.com ', password_hash: null };

function deletions(): string[] {
  const { calls } = db.current;
  return calls.flatMap((call, index) => {
    if (call.method !== 'delete') return [];
    const filter = calls[index + 1];
    return [`${call.table}.${String(filter.args[0])}`];
  });
}

function updates(): Array<{ table: string; values: unknown }> {
  return db.current.calls
    .filter(call => call.method === 'update')
    .map(call => ({ table: call.table, values: call.args[0] }));
}

beforeEach(() => {
  vi.clearAllMocks();
  db.current = createSupabaseChainMock();
  mockRemove.mockResolvedValue({ error: null });
  mockGetStripeClient.mockReturnValue({ subscriptions: { cancel: mockCancel } });
  mockCancel.mockResolvedValue({ id: 'sub_1', status: 'canceled' });
});

describe('deleteAccountSchema', () => {
  it('accepts only the literal confirmation word', () => {
    expect(deleteAccountSchema.safeParse({ confirmation: 'ELIMINAR' }).success).toBe(true);
    expect(deleteAccountSchema.safeParse({ confirmation: 'eliminar' }).success).toBe(false);
    expect(deleteAccountSchema.safeParse({}).success).toBe(false);
  });

  it('rejects an empty password', () => {
    expect(deleteAccountSchema.safeParse({ confirmation: 'ELIMINAR', password: '' }).success).toBe(false);
  });
});

describe('verifyAccountPassword', () => {
  it('checks bcrypt hashes', async () => {
    const hash = await bcrypt.hash('Secreta1!', 4);
    expect(await verifyAccountPassword('Secreta1!', hash)).toBe(true);
    expect(await verifyAccountPassword('otra', hash)).toBe(false);
  });

  it('checks legacy SHA256 hashes', async () => {
    const hash = crypto.createHash('sha256').update('legacy').digest('hex');
    expect(await verifyAccountPassword('legacy', hash)).toBe(true);
    expect(await verifyAccountPassword('nope', hash)).toBe(false);
  });
});

describe('getDeletableAccount', () => {
  it('maps the user row', async () => {
    db.current.queue('users', { data: { id: USER, email: 'a@b.es', password_hash: '$2b$x' } });
    expect(await getDeletableAccount(USER)).toEqual({ id: USER, email: 'a@b.es', passwordHash: '$2b$x' });
  });

  it('returns null when the user no longer exists', async () => {
    expect(await getDeletableAccount(USER)).toBeNull();
  });

  it('throws a db_error on query failure', async () => {
    db.current.queue('users', { error: { message: 'boom' } });
    await expect(getDeletableAccount(USER)).rejects.toMatchObject({ code: 'db_error', step: 'users:lookup' });
  });
});

describe('cancelLiveSubscription', () => {
  it('does nothing without a Stripe subscription', async () => {
    db.current.queue('subscriptions', { data: { stripe_subscription_id: null, status: 'none' } });
    await cancelLiveSubscription(USER);
    expect(mockGetStripeClient).not.toHaveBeenCalled();
  });

  it('skips subscriptions that are already canceled', async () => {
    db.current.queue('subscriptions', { data: { stripe_subscription_id: 'sub_1', status: 'canceled' } });
    await cancelLiveSubscription(USER);
    expect(mockCancel).not.toHaveBeenCalled();
  });

  it('cancels a live subscription immediately and marks it canceled', async () => {
    db.current.queue('subscriptions', { data: { stripe_subscription_id: 'sub_1', status: 'active' } });
    await cancelLiveSubscription(USER);
    expect(mockCancel).toHaveBeenCalledWith('sub_1');
    expect(updates()).toEqual([
      { table: 'subscriptions', values: expect.objectContaining({ status: 'canceled' }) },
    ]);
  });

  it('treats a subscription missing in Stripe as already canceled', async () => {
    db.current.queue('subscriptions', { data: { stripe_subscription_id: 'sub_1', status: 'trialing' } });
    mockCancel.mockRejectedValue({ code: 'resource_missing' });
    await expect(cancelLiveSubscription(USER)).resolves.toBeUndefined();
  });

  it('aborts when Stripe rejects the cancel', async () => {
    db.current.queue('subscriptions', { data: { stripe_subscription_id: 'sub_1', status: 'past_due' } });
    mockCancel.mockRejectedValue(new Error('network'));
    await expect(cancelLiveSubscription(USER)).rejects.toMatchObject({ code: 'stripe_cancel_failed' });
  });

  it('aborts with stripe_unconfigured when Stripe is not configured', async () => {
    db.current.queue('subscriptions', { data: { stripe_subscription_id: 'sub_1', status: 'active' } });
    mockGetStripeClient.mockReturnValue(null);
    const error = await cancelLiveSubscription(USER).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AccountDeletionError);
    expect(error).toMatchObject({ code: 'stripe_unconfigured' });
  });

  it('fails when the subscription lookup fails', async () => {
    db.current.queue('subscriptions', { error: { message: 'boom' } });
    await expect(cancelLiveSubscription(USER)).rejects.toMatchObject({ step: 'subscriptions:lookup' });
  });
});

describe('deleteUserAccount', () => {
  it('is a no-op when the account is already gone', async () => {
    await deleteUserAccount(USER);
    expect(deletions()).toEqual([]);
  });

  it('deletes everything in dependency order and the user row last', async () => {
    db.current.queue('users', { data: ACCOUNT_ROW });
    db.current.queue('subscriptions', { data: { stripe_subscription_id: null, status: 'none' } });
    db.current.queue('initiatives', { data: [{ id: 'ini-1' }] });
    db.current.queue('referral_codes', { data: [{ code: 'AMIGO-1' }] });

    await deleteUserAccount(USER);

    expect(deletions()).toEqual([
      'likes.user_id',
      'reposts.user_id',
      'challenge_entries.user_id',
      'objectives.user_id',
      'manifestation_logs.user_id',
      'manifestations.user_id',
      'entries.user_id',
      'habit_links.requester_id',
      'habit_links.responder_id',
      'habit_badges.user_id',
      'habit_logs.user_id',
      'habits.user_id',
      'direct_messages.sender_id',
      'conversations.user_a_id',
      'conversations.user_b_id',
      'initiative_messages.user_id',
      'initiative_logs.user_id',
      'initiative_participants.user_id',
      'initiative_messages.initiative_id',
      'initiatives.creator_id',
      'follows.follower_id',
      'follows.following_id',
      'notifications.user_id',
      'push_tokens.user_id',
      'referral_rewards.user_id',
      'referrals.referred_user_id',
      'referrals.code',
      'referral_codes.user_id',
      'subscriptions.user_id',
      'founders.user_id',
      'login_attempts.email',
      'users.id',
    ]);
    expect(updates()).toEqual([
      { table: 'affiliates', values: { user_id: null } },
      { table: 'product_events', values: { user_id: null } },
    ]);
    const loginAttemptsFilter = db.current.calls.find(call => call.table === 'login_attempts' && call.method === 'eq');
    expect(loginAttemptsFilter?.args).toEqual(['email', 'ana@example.com']);
    expect(mockRemove).toHaveBeenCalledWith([`${USER}.webp`]);
  });

  it('skips lookups-dependent deletes when there is nothing to cascade', async () => {
    db.current.queue('users', { data: ACCOUNT_ROW });
    db.current.queue('subscriptions', { data: null });

    await deleteUserAccount(USER);

    expect(deletions()).not.toContain('initiative_messages.initiative_id');
    expect(deletions()).not.toContain('referrals.code');
    expect(deletions().at(-1)).toBe('users.id');
  });

  it('cancels the live subscription before deleting any row', async () => {
    db.current.queue('users', { data: ACCOUNT_ROW });
    db.current.queue('subscriptions', { data: { stripe_subscription_id: 'sub_1', status: 'active' } });
    mockCancel.mockImplementation(async () => {
      expect(deletions()).toEqual([]);
      return { id: 'sub_1' };
    });

    await deleteUserAccount(USER);
    expect(mockCancel).toHaveBeenCalledWith('sub_1');
    expect(deletions().at(-1)).toBe('users.id');
  });

  it('deletes nothing when Stripe is unconfigured and the subscription is live', async () => {
    db.current.queue('users', { data: ACCOUNT_ROW });
    db.current.queue('subscriptions', { data: { stripe_subscription_id: 'sub_1', status: 'active' } });
    mockGetStripeClient.mockReturnValue(null);

    await expect(deleteUserAccount(USER)).rejects.toMatchObject({ code: 'stripe_unconfigured' });
    expect(deletions()).toEqual([]);
  });

  it('proceeds without Stripe when there is no live subscription', async () => {
    db.current.queue('users', { data: ACCOUNT_ROW });
    db.current.queue('subscriptions', { data: { stripe_subscription_id: 'sub_1', status: 'canceled' } });
    mockGetStripeClient.mockReturnValue(null);

    await deleteUserAccount(USER);
    expect(deletions().at(-1)).toBe('users.id');
  });

  it('stops at the first failing step and never deletes the user row', async () => {
    db.current.queue('users', { data: ACCOUNT_ROW });
    db.current.queue('entries', { error: { message: 'fk violation' } });

    await expect(deleteUserAccount(USER)).rejects.toMatchObject({ code: 'db_error', step: 'entries.user_id' });
    expect(deletions()).not.toContain('users.id');
    expect(mockLogger.error).toHaveBeenCalledWith('Account deletion step failed', {
      step: 'entries.user_id',
      detail: 'fk violation',
    });
  });

  it('fails on lookup and anonymise errors', async () => {
    db.current.queue('users', { data: ACCOUNT_ROW });
    db.current.queue('initiatives', { error: { message: 'boom' } });
    await expect(deleteUserAccount(USER)).rejects.toMatchObject({ step: 'initiatives:lookup' });

    db.current = createSupabaseChainMock();
    db.current.queue('users', { data: ACCOUNT_ROW });
    db.current.queue('affiliates', { error: { message: 'boom' } });
    await expect(deleteUserAccount(USER)).rejects.toMatchObject({ step: 'affiliates.user_id:anonymise' });
  });

  it('keeps going when the avatar cannot be removed', async () => {
    db.current.queue('users', { data: ACCOUNT_ROW });
    mockRemove.mockResolvedValue({ error: { message: 'not found' } });

    await deleteUserAccount(USER);
    expect(mockLogger.warn).toHaveBeenCalledWith('Could not remove avatar during account deletion', {
      userId: USER,
      detail: 'not found',
    });
    expect(deletions().at(-1)).toBe('users.id');
  });
});
