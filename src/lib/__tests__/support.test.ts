import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockFrom, mockVerify } = vi.hoisted(() => ({ mockFrom: vi.fn(), mockVerify: vi.fn() }));

vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: mockFrom } }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/recaptcha', () => ({ verifyRecaptcha: mockVerify }));

import {
  createSlidingWindowLimiter,
  listSupportMessages,
  submitSupportMessage,
  updateSupportMessage,
  SUPPORT_ERRORS,
  SUPPORT_RATE_LIMIT_MAX,
  SUPPORT_RATE_WINDOW_MS,
  type SubmitSupportInput,
} from '../support';
import { SUPPORT_RECAPTCHA_ACTION } from '@/lib/support-contact';

type Result = { data?: unknown; error?: { message: string } | null; count?: number | null };
type Builder = Record<string, ReturnType<typeof vi.fn>> & { then: (r: (v: Result) => unknown) => Promise<unknown> };

const CHAIN_METHODS = ['select', 'eq', 'in', 'gte', 'order', 'limit', 'update', 'insert'];

function chain(result: Result): Builder {
  const b = {} as Builder;
  for (const m of CHAIN_METHODS) b[m] = vi.fn(() => b);
  b.maybeSingle = vi.fn(() => Promise.resolve(result));
  b.single = vi.fn(() => Promise.resolve(result));
  b.then = (resolve) => Promise.resolve(result).then(resolve);
  return b;
}

function queue(...results: Result[]): Builder[] {
  const builders = results.map(chain);
  builders.forEach((b) => mockFrom.mockReturnValueOnce(b));
  return builders;
}

const USER = '11111111-1111-4111-8111-111111111111';
const MSG = '22222222-2222-4222-8222-222222222222';
let ipCounter = 0;

function input(overrides: Partial<SubmitSupportInput> = {}): SubmitSupportInput {
  ipCounter += 1;
  return { userId: null, email: 'ana@example.com', category: 'bug', message: 'No carga', token: 'tok', ip: `10.0.0.${ipCounter}`, ...overrides };
}

beforeEach(() => {
  mockFrom.mockReset();
  mockVerify.mockReset();
  mockVerify.mockResolvedValue(true);
});

describe('SUPPORT_ERRORS', () => {
  it('maps codes to HTTP statuses', () => {
    expect(SUPPORT_ERRORS.email_required.status).toBe(400);
    expect(SUPPORT_ERRORS.recaptcha_failed.status).toBe(400);
    expect(SUPPORT_ERRORS.rate_limited.status).toBe(429);
    expect(SUPPORT_ERRORS.not_found.status).toBe(404);
    expect(SUPPORT_ERRORS.db_error.status).toBe(500);
  });
});

describe('createSlidingWindowLimiter', () => {
  it('allows max hits per window and recovers after it', () => {
    const limiter = createSlidingWindowLimiter({ max: 2, windowMs: 1000, maxKeys: 100 });
    expect(limiter.consume('a', 0)).toBe(true);
    expect(limiter.consume('a', 10)).toBe(true);
    expect(limiter.consume('a', 20)).toBe(false);
    expect(limiter.consume('b', 20)).toBe(true);
    expect(limiter.consume('a', 1005)).toBe(true);
  });

  it('prunes expired keys when the map is full', () => {
    const limiter = createSlidingWindowLimiter({ max: 1, windowMs: 1000, maxKeys: 2 });
    expect(limiter.consume('a', 0)).toBe(true);
    expect(limiter.consume('b', 500)).toBe(true);
    // 'a' expired and is pruned; 'b' is still inside its window and keeps its quota used.
    expect(limiter.consume('c', 1200)).toBe(true);
    expect(limiter.consume('b', 1300)).toBe(false);
    expect(limiter.consume('a', 1300)).toBe(true);
  });
});

describe('submitSupportMessage', () => {
  it('requires an email from guests before anything else', async () => {
    expect(await submitSupportMessage(input({ email: undefined }))).toEqual({ ok: false, code: 'email_required' });
    expect(mockVerify).not.toHaveBeenCalled();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('stores a guest message with the given email', async () => {
    const [count, insert] = queue({ count: 0 }, { data: { id: MSG } });
    const result = await submitSupportMessage(input({ category: 'withdrawal', message: 'Desisto' }));
    expect(result).toEqual({ ok: true, data: { id: MSG } });
    expect(mockVerify).toHaveBeenCalledWith('tok', SUPPORT_RECAPTCHA_ACTION);
    expect(count.eq).toHaveBeenCalledWith('email', 'ana@example.com');
    expect(insert.insert).toHaveBeenCalledWith({ user_id: null, email: 'ana@example.com', category: 'withdrawal', message: 'Desisto' });
  });

  it('uses the account email for signed-in users who give none', async () => {
    const [count, , insert] = queue({ count: 1 }, { data: { email: 'yo@example.com' } }, { data: { id: MSG } });
    const result = await submitSupportMessage(input({ userId: USER, email: undefined }));
    expect(result.ok).toBe(true);
    expect(count.eq).toHaveBeenCalledWith('user_id', USER);
    expect(insert.insert).toHaveBeenCalledWith(expect.objectContaining({ user_id: USER, email: 'yo@example.com' }));
  });

  it('stores a null email when the account has none', async () => {
    const [, , insert] = queue({ count: null }, { data: null }, { data: { id: MSG } });
    await submitSupportMessage(input({ userId: USER, email: undefined }));
    expect(insert.insert).toHaveBeenCalledWith(expect.objectContaining({ email: null }));
  });

  it('keeps an explicit email for signed-in users', async () => {
    const [, insert] = queue({ count: 0 }, { data: { id: MSG } });
    await submitSupportMessage(input({ userId: USER, email: 'otro@example.com' }));
    expect(insert.insert).toHaveBeenCalledWith(expect.objectContaining({ user_id: USER, email: 'otro@example.com' }));
  });

  it('rejects a failed reCAPTCHA without touching the database', async () => {
    mockVerify.mockResolvedValue(false);
    expect(await submitSupportMessage(input())).toEqual({ ok: false, code: 'recaptcha_failed' });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('limits per account / email in the last hour', async () => {
    const [count] = queue({ count: SUPPORT_RATE_LIMIT_MAX });
    expect(await submitSupportMessage(input({ userId: USER }))).toEqual({ ok: false, code: 'rate_limited' });
    const since = Date.parse(count.gte.mock.calls[0][1] as string);
    expect(Date.now() - since).toBeGreaterThanOrEqual(SUPPORT_RATE_WINDOW_MS);
    expect(Date.now() - since).toBeLessThan(SUPPORT_RATE_WINDOW_MS + 5000);
  });

  it('limits per IP before calling reCAPTCHA', async () => {
    const ip = '192.168.1.1';
    for (let i = 0; i < SUPPORT_RATE_LIMIT_MAX; i += 1) {
      queue({ count: 0 }, { data: { id: MSG } });
      expect((await submitSupportMessage(input({ ip, email: `u${i}@example.com` }))).ok).toBe(true);
    }
    mockVerify.mockClear();
    expect(await submitSupportMessage(input({ ip, email: 'otra@example.com' }))).toEqual({ ok: false, code: 'rate_limited' });
    expect(mockVerify).not.toHaveBeenCalled();
  });

  it('returns db_error when counting or inserting fails', async () => {
    queue({ error: { message: 'down' } });
    expect(await submitSupportMessage(input())).toEqual({ ok: false, code: 'db_error' });
    queue({ count: 0 }, { error: { message: 'check violation' } });
    expect(await submitSupportMessage(input())).toEqual({ ok: false, code: 'db_error' });
    queue({ count: 0 }, { data: null });
    expect(await submitSupportMessage(input())).toEqual({ ok: false, code: 'db_error' });
  });
});

describe('listSupportMessages', () => {
  const row = {
    id: MSG,
    user_id: USER,
    email: 'yo@example.com',
    category: 'billing',
    message: 'Cobro doble',
    status: 'open',
    created_at: '2026-10-21T10:00:00Z',
    answered_at: null,
  };

  it('maps rows and resolves aliases', async () => {
    const guestRow = { ...row, id: 'g', user_id: null, email: 'g@example.com' };
    const [list, users] = queue({ data: [row, guestRow, { ...row, id: 'n', user_id: 'missing' }] }, { data: [{ id: USER, alias: 'ana' }] });
    const result = await listSupportMessages('open');
    expect(list.eq).toHaveBeenCalledWith('status', 'open');
    expect(users.in).toHaveBeenCalledWith('id', [USER, 'missing']);
    expect(result).toEqual({
      ok: true,
      data: [
        { id: MSG, category: 'billing', message: 'Cobro doble', status: 'open', email: 'yo@example.com', createdAt: row.created_at, answeredAt: null, user: { id: USER, alias: 'ana' } },
        { id: 'g', category: 'billing', message: 'Cobro doble', status: 'open', email: 'g@example.com', createdAt: row.created_at, answeredAt: null, user: null },
        { id: 'n', category: 'billing', message: 'Cobro doble', status: 'open', email: 'yo@example.com', createdAt: row.created_at, answeredAt: null, user: { id: 'missing', alias: null } },
      ],
    });
  });

  it('skips the alias lookup when there are no accounts', async () => {
    queue({ data: null });
    expect(await listSupportMessages('closed')).toEqual({ ok: true, data: [] });
    expect(mockFrom).toHaveBeenCalledTimes(1);
  });

  it('tolerates a failed alias lookup', async () => {
    queue({ data: [row] }, { data: null, error: { message: 'x' } });
    const result = await listSupportMessages('open');
    expect(result.ok && result.data[0].user).toEqual({ id: USER, alias: null });
  });

  it('returns db_error on query failure', async () => {
    queue({ error: { message: 'down' } });
    expect(await listSupportMessages('open')).toEqual({ ok: false, code: 'db_error' });
  });
});

describe('updateSupportMessage', () => {
  it('stamps answered_at when answering', async () => {
    const [b] = queue({ data: { id: MSG } });
    expect(await updateSupportMessage({ id: MSG, status: 'answered' })).toEqual({ ok: true, data: undefined });
    const changes = b.update.mock.calls[0][0] as { status: string; answered_at: string };
    expect(changes.status).toBe('answered');
    expect(Number.isNaN(Date.parse(changes.answered_at))).toBe(false);
    expect(b.eq).toHaveBeenCalledWith('id', MSG);
  });

  it('only changes the status when closing', async () => {
    const [b] = queue({ data: { id: MSG } });
    await updateSupportMessage({ id: MSG, status: 'closed' });
    expect(b.update).toHaveBeenCalledWith({ status: 'closed' });
  });

  it('returns not_found and db_error', async () => {
    queue({ data: null });
    expect(await updateSupportMessage({ id: MSG, status: 'closed' })).toEqual({ ok: false, code: 'not_found' });
    queue({ error: { message: 'down' } });
    expect(await updateSupportMessage({ id: MSG, status: 'closed' })).toEqual({ ok: false, code: 'db_error' });
  });
});
