import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockCheckLockout } = vi.hoisted(() => ({ mockCheckLockout: vi.fn() }));

vi.mock('@/lib/entitlements', () => ({ getEntitlements: vi.fn() }));
vi.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: {
    from: () => ({ select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }) }),
  },
}));
vi.mock('@/lib/auth-lockout', () => ({
  checkLockout: mockCheckLockout,
  recordLoginAttempt: vi.fn(),
}));
vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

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

const CREDENTIALS = { email: 'user@example.com', password: 'secret-password' };

describe('credentials authorize — lockout IP', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckLockout.mockResolvedValue({ locked: true, remainingSeconds: 60, failedAttempts: 5 });
  });

  it('keys the lockout on the proxy-appended X-Forwarded-For entry, not the spoofed first one', async () => {
    const result = await getAuthorize()(CREDENTIALS, {
      headers: { 'x-forwarded-for': '1.2.3.4, 203.0.113.20' },
    });

    expect(result).toBeNull();
    expect(mockCheckLockout).toHaveBeenCalledWith('203.0.113.20', CREDENTIALS.email);
  });

  it('prefers X-Real-IP set by nginx', async () => {
    await getAuthorize()(CREDENTIALS, {
      headers: { 'x-forwarded-for': '1.2.3.4, 203.0.113.21', 'x-real-ip': '203.0.113.21' },
    });

    expect(mockCheckLockout).toHaveBeenCalledWith('203.0.113.21', CREDENTIALS.email);
  });
});
