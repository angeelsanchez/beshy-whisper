import { describe, it, expect, vi, beforeEach } from 'vitest';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';

const { mockCheckLockout, mockRecordLoginAttempt, mockFrom, mockLogger } = vi.hoisted(() => ({
  mockCheckLockout: vi.fn(),
  mockRecordLoginAttempt: vi.fn(),
  mockFrom: vi.fn(),
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/entitlements', () => ({ getEntitlements: vi.fn() }));
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: mockFrom } }));
vi.mock('@/lib/auth-lockout', () => ({
  checkLockout: mockCheckLockout,
  recordLoginAttempt: mockRecordLoginAttempt,
}));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import { authOptions } from '../auth';

type AuthorizeFn = (
  credentials: Record<string, string>,
  req: { headers: Record<string, string> },
) => Promise<unknown>;

function getAuthorize(): AuthorizeFn {
  const provider = authOptions.providers.find((p) => p.id === 'credentials') as unknown as {
    options: { authorize: AuthorizeFn };
  };
  return provider.options.authorize;
}

const PASSWORD = 'secret-password';
const CREDENTIALS = { email: 'user@example.com', password: PASSWORD };
const REQ = { headers: { 'x-real-ip': '203.0.113.30' } };
const TEST_BCRYPT_COST = 4;
const UNLOCKED = { locked: false, remainingSeconds: 0, failedAttempts: 0 };

interface UserRowOverrides {
  readonly password_hash?: string | null;
  readonly name?: string | null;
  readonly bsy_id?: string | null;
  readonly role?: string | null;
}

function userRow(overrides: UserRowOverrides = {}): Record<string, unknown> {
  return {
    id: 'u-1',
    email: CREDENTIALS.email,
    alias: 'BSY007',
    name: 'Ana',
    bsy_id: 'BSY007',
    role: 'user',
    profile_photo_url: null,
    bio: null,
    password_hash: bcrypt.hashSync(PASSWORD, TEST_BCRYPT_COST),
    ...overrides,
  };
}

interface UsersTableMock {
  readonly select: ReturnType<typeof vi.fn>;
  readonly update: ReturnType<typeof vi.fn>;
}

function mockUsersTable(row: Record<string, unknown> | null): UsersTableMock {
  const single = vi.fn().mockResolvedValue({ data: row, error: null });
  const select = vi.fn(() => ({ eq: () => ({ single }) }));
  const update = vi.fn(() => ({ eq: vi.fn().mockResolvedValue({ error: null }) }));
  mockFrom.mockImplementation(() => ({ select, update }));
  return { select, update };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockCheckLockout.mockResolvedValue(UNLOCKED);
  mockRecordLoginAttempt.mockResolvedValue(undefined);
});

describe('credentials authorize', () => {
  it('starts the lockout check and the user lookup together', async () => {
    let releaseLockout: (value: typeof UNLOCKED) => void = () => {};
    mockCheckLockout.mockReturnValue(new Promise((resolve) => { releaseLockout = resolve; }));
    const users = mockUsersTable(userRow());

    const pending = getAuthorize()(CREDENTIALS, REQ);
    await Promise.resolve();

    expect(users.select).toHaveBeenCalledTimes(1);
    releaseLockout(UNLOCKED);
    await expect(pending).resolves.toMatchObject({ id: 'u-1' });
  });

  it('selects an explicit column list instead of *', async () => {
    const users = mockUsersTable(userRow());

    await getAuthorize()(CREDENTIALS, REQ);

    const columns = String(users.select.mock.calls[0][0]);
    expect(columns).not.toContain('*');
    expect(columns).toContain('password_hash');
  });

  it('rejects a locked account without checking the password or recording an attempt', async () => {
    mockCheckLockout.mockResolvedValue({ locked: true, remainingSeconds: 60, failedAttempts: 5 });
    mockUsersTable(userRow());
    const compare = vi.spyOn(bcrypt, 'compare');

    const result = await getAuthorize()(CREDENTIALS, REQ);

    expect(result).toBeNull();
    expect(compare).not.toHaveBeenCalled();
    expect(mockRecordLoginAttempt).not.toHaveBeenCalled();
    compare.mockRestore();
  });

  it('returns null and awaits the failed attempt for a wrong password', async () => {
    mockUsersTable(userRow());

    const result = await getAuthorize()({ ...CREDENTIALS, password: 'wrong-password' }, REQ);

    expect(result).toBeNull();
    expect(mockRecordLoginAttempt).toHaveBeenCalledWith('203.0.113.30', CREDENTIALS.email, false);
  });

  it('returns null and records a failure for an unknown email', async () => {
    mockUsersTable(null);

    expect(await getAuthorize()(CREDENTIALS, REQ)).toBeNull();
    expect(mockRecordLoginAttempt).toHaveBeenCalledWith('203.0.113.30', CREDENTIALS.email, false);
  });

  it('returns null for a user without a password (Google-only account)', async () => {
    mockUsersTable(userRow({ password_hash: null }));

    expect(await getAuthorize()(CREDENTIALS, REQ)).toBeNull();
    expect(mockRecordLoginAttempt).toHaveBeenCalledWith('203.0.113.30', CREDENTIALS.email, false);
  });

  it('returns the session user with the same fallbacks the signIn callback applied', async () => {
    mockUsersTable(userRow({ name: null, bsy_id: null, role: null }));

    const result = await getAuthorize()(CREDENTIALS, REQ);

    expect(result).toEqual({
      id: 'u-1',
      email: CREDENTIALS.email,
      alias: 'BSY007',
      name: 'Usuario BSY007',
      bsy_id: 'BSY007',
      role: 'user',
      profile_photo_url: null,
      bio: null,
    });
    expect(result).not.toHaveProperty('password_hash');
  });

  it('records a successful attempt without waiting for it', async () => {
    mockUsersTable(userRow());
    mockRecordLoginAttempt.mockReturnValue(new Promise(() => {}));

    const result = await getAuthorize()(CREDENTIALS, REQ);

    expect(result).toMatchObject({ id: 'u-1' });
    expect(mockRecordLoginAttempt).toHaveBeenCalledWith('203.0.113.30', CREDENTIALS.email, true);
  });

  it('logs instead of failing the login when the background success record rejects', async () => {
    mockUsersTable(userRow());
    mockRecordLoginAttempt.mockRejectedValue(new Error('network down'));

    const result = await getAuthorize()(CREDENTIALS, REQ);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(result).toMatchObject({ id: 'u-1' });
    expect(mockLogger.error).toHaveBeenCalledWith(
      'Error recording successful login attempt',
      expect.objectContaining({ detail: expect.stringContaining('network down') }),
    );
  });

  it('accepts a legacy SHA-256 hash and upgrades it to bcrypt', async () => {
    const legacyHash = crypto.createHash('sha256').update(PASSWORD).digest('hex');
    const users = mockUsersTable(userRow({ password_hash: legacyHash }));

    const result = await getAuthorize()(CREDENTIALS, REQ);

    expect(result).toMatchObject({ id: 'u-1' });
    const updatePayload = users.update.mock.calls[0][0] as { password_hash: string };
    expect(updatePayload.password_hash.startsWith('$2')).toBe(true);
  });

  it('rejects a wrong password against a legacy hash without upgrading it', async () => {
    const legacyHash = crypto.createHash('sha256').update(PASSWORD).digest('hex');
    const users = mockUsersTable(userRow({ password_hash: legacyHash }));

    expect(await getAuthorize()({ ...CREDENTIALS, password: 'nope' }, REQ)).toBeNull();
    expect(users.update).not.toHaveBeenCalled();
  });

  it('returns null when email or password is missing', async () => {
    expect(await getAuthorize()({ email: '', password: PASSWORD }, REQ)).toBeNull();
    expect(mockCheckLockout).not.toHaveBeenCalled();
  });
});

describe('signIn callback', () => {
  it('does not query Supabase again for a credentials login', async () => {
    const allowed = await authOptions.callbacks!.signIn!({
      user: { id: 'u-1', email: CREDENTIALS.email },
      account: { provider: 'credentials', type: 'credentials', providerAccountId: 'u-1' },
    } as never);

    expect(allowed).toBe(true);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('still looks the user up for Google logins', async () => {
    const existing = { id: 'u-2', alias: 'BSY010', bsy_id: 'BSY010', name: 'Leo', role: 'user', google_id: 'g-1' };
    const single = vi.fn().mockResolvedValue({ data: existing, error: null });
    mockFrom.mockImplementation(() => ({ select: () => ({ eq: () => ({ single }) }) }));
    const user: Record<string, unknown> = { id: 'g-1', email: 'leo@example.com' };

    const allowed = await authOptions.callbacks!.signIn!({
      user,
      account: { provider: 'google', type: 'oauth', providerAccountId: 'g-1' },
      profile: { name: 'Leo' },
    } as never);

    expect(allowed).toBe(true);
    expect(single).toHaveBeenCalledTimes(1);
    expect(user.id).toBe('u-2');
  });

  it('rejects a user without email', async () => {
    const allowed = await authOptions.callbacks!.signIn!({
      user: { id: 'u-1' },
      account: { provider: 'credentials', type: 'credentials', providerAccountId: 'u-1' },
    } as never);

    expect(allowed).toBe(false);
  });
});
