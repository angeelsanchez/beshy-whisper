import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const {
  mockGetServerSession,
  mockGetDeletableAccount,
  mockVerifyPassword,
  mockDeleteUserAccount,
  mockCheckLockout,
  mockRecordLoginAttempt,
} = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockGetDeletableAccount: vi.fn(),
  mockVerifyPassword: vi.fn(),
  mockDeleteUserAccount: vi.fn(),
  mockCheckLockout: vi.fn(),
  mockRecordLoginAttempt: vi.fn(),
}));

vi.mock('next-auth', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('@/lib/auth-lockout', () => ({
  checkLockout: mockCheckLockout,
  recordLoginAttempt: mockRecordLoginAttempt,
}));
vi.mock('@/lib/account-deletion', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/account-deletion')>();
  return {
    ...actual,
    getDeletableAccount: mockGetDeletableAccount,
    verifyAccountPassword: mockVerifyPassword,
    deleteUserAccount: mockDeleteUserAccount,
  };
});

import { AccountDeletionError } from '@/lib/account-deletion';
import { DELETE, GET } from '../route';

const SESSION = { user: { id: 'user-1' } };
const GOOGLE_ACCOUNT = { id: 'user-1', email: 'g@x.es', passwordHash: null };
const CREDENTIALS_ACCOUNT = { id: 'user-1', email: 'c@x.es', passwordHash: '$2b$12$hash' };

function deleteRequest(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/user/account', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', 'x-real-ip': '203.0.113.7' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('/api/user/account', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetServerSession.mockResolvedValue(SESSION);
    mockGetDeletableAccount.mockResolvedValue(GOOGLE_ACCOUNT);
    mockDeleteUserAccount.mockResolvedValue(undefined);
    mockCheckLockout.mockResolvedValue({ locked: false, remainingSeconds: 0, failedAttempts: 0 });
  });

  describe('GET', () => {
    it('returns 401 without session', async () => {
      mockGetServerSession.mockResolvedValue(null);
      expect((await GET()).status).toBe(401);
    });

    it('reports whether a password is required', async () => {
      expect(await (await GET()).json()).toEqual({ requiresPassword: false });
      mockGetDeletableAccount.mockResolvedValue(CREDENTIALS_ACCOUNT);
      expect(await (await GET()).json()).toEqual({ requiresPassword: true });
    });

    it('returns 500 when the lookup fails', async () => {
      mockGetDeletableAccount.mockRejectedValue(new AccountDeletionError('db_error', 'users:lookup'));
      expect((await GET()).status).toBe(500);
    });
  });

  describe('DELETE', () => {
    it('returns 401 without session', async () => {
      mockGetServerSession.mockResolvedValue(null);
      expect((await DELETE(deleteRequest({ confirmation: 'ELIMINAR' }))).status).toBe(401);
      expect(mockDeleteUserAccount).not.toHaveBeenCalled();
    });

    it('returns 400 for a wrong confirmation word', async () => {
      const res = await DELETE(deleteRequest({ confirmation: 'eliminar' }));
      expect(res.status).toBe(400);
      expect((await res.json()).details.confirmation).toBeDefined();
      expect(mockDeleteUserAccount).not.toHaveBeenCalled();
    });

    it('returns 400 for a malformed body', async () => {
      expect((await DELETE(deleteRequest('not-json'))).status).toBe(400);
    });

    it('returns 400 when a credentials user omits the password', async () => {
      mockGetDeletableAccount.mockResolvedValue(CREDENTIALS_ACCOUNT);
      const res = await DELETE(deleteRequest({ confirmation: 'ELIMINAR' }));
      expect(res.status).toBe(400);
      expect((await res.json()).details.password).toEqual(['Introduce tu contraseña']);
      expect(mockDeleteUserAccount).not.toHaveBeenCalled();
    });

    it('returns 403 and records a failed attempt on a wrong password', async () => {
      mockGetDeletableAccount.mockResolvedValue(CREDENTIALS_ACCOUNT);
      mockVerifyPassword.mockResolvedValue(false);
      const res = await DELETE(deleteRequest({ confirmation: 'ELIMINAR', password: 'mala' }));
      expect(res.status).toBe(403);
      expect(mockRecordLoginAttempt).toHaveBeenCalledWith('203.0.113.7', 'c@x.es', false);
      expect(mockDeleteUserAccount).not.toHaveBeenCalled();
    });

    it('returns 429 while the account is locked out', async () => {
      mockGetDeletableAccount.mockResolvedValue(CREDENTIALS_ACCOUNT);
      mockCheckLockout.mockResolvedValue({ locked: true, remainingSeconds: 60, failedAttempts: 5 });
      const res = await DELETE(deleteRequest({ confirmation: 'ELIMINAR', password: 'x' }));
      expect(res.status).toBe(429);
      expect(mockVerifyPassword).not.toHaveBeenCalled();
    });

    it('returns 204 for a credentials user with the right password', async () => {
      mockGetDeletableAccount.mockResolvedValue(CREDENTIALS_ACCOUNT);
      mockVerifyPassword.mockResolvedValue(true);
      const res = await DELETE(deleteRequest({ confirmation: 'ELIMINAR', password: 'Buena1!' }));
      expect(res.status).toBe(204);
      expect(mockVerifyPassword).toHaveBeenCalledWith('Buena1!', '$2b$12$hash');
      expect(mockDeleteUserAccount).toHaveBeenCalledWith('user-1');
    });

    it('returns 204 for a Google user with only the confirmation word', async () => {
      const res = await DELETE(deleteRequest({ confirmation: 'ELIMINAR' }));
      expect(res.status).toBe(204);
      expect(mockVerifyPassword).not.toHaveBeenCalled();
      expect(mockDeleteUserAccount).toHaveBeenCalledWith('user-1');
    });

    it('returns 204 without deleting when the account is already gone', async () => {
      mockGetDeletableAccount.mockResolvedValue(null);
      expect((await DELETE(deleteRequest({ confirmation: 'ELIMINAR' }))).status).toBe(204);
      expect(mockDeleteUserAccount).not.toHaveBeenCalled();
    });

    it('returns 503 when Stripe is needed but not configured', async () => {
      mockDeleteUserAccount.mockRejectedValue(new AccountDeletionError('stripe_unconfigured', 'stripe:cancel'));
      expect((await DELETE(deleteRequest({ confirmation: 'ELIMINAR' }))).status).toBe(503);
    });

    it('returns 500 on deletion failures', async () => {
      mockDeleteUserAccount.mockRejectedValue(new AccountDeletionError('db_error', 'entries.user_id'));
      expect((await DELETE(deleteRequest({ confirmation: 'ELIMINAR' }))).status).toBe(500);

      mockDeleteUserAccount.mockRejectedValue(new Error('unexpected'));
      const res = await DELETE(deleteRequest({ confirmation: 'ELIMINAR' }));
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ error: 'No se pudo eliminar la cuenta' });
    });
  });
});
