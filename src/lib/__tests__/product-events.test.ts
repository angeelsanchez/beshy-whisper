import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockInsert, mockLogger } = vi.hoisted(() => ({
  mockInsert: vi.fn(),
  mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/logger', () => ({ logger: mockLogger }));
vi.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: { from: vi.fn(() => ({ insert: mockInsert })) },
}));

import { track } from '../product-events';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('track', () => {
  it('inserts the event with default empty props and the current app env', async () => {
    mockInsert.mockResolvedValue({ error: null });
    await track('user-1', 'founder_granted');
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'user-1', name: 'founder_granted', props: {} })
    );
  });

  it('passes through custom props', async () => {
    mockInsert.mockResolvedValue({ error: null });
    await track('user-1', 'whisper_created', { franja: 'DIA', private: false });
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ props: { franja: 'DIA', private: false } })
    );
  });

  it.each([
    ['focus_session_finished', { kind: 'lectura', minutes: 25 }],
    ['frog_created', { barrier: null, forDate: 'today' }],
    ['frog_first_step', { barrier: 'miedo' }],
    ['frog_eaten', { barrier: null }],
    ['data_exported', { format: 'json' }],
  ] as const)('records the v2 event %s', async (name, props) => {
    mockInsert.mockResolvedValue({ error: null });
    await track('user-1', name, props);
    expect(mockInsert).toHaveBeenCalledWith(expect.objectContaining({ name, props }));
  });

  it('allows a null userId (anonymous/system events)', async () => {
    mockInsert.mockResolvedValue({ error: null });
    await track(null, 'trial_expired');
    expect(mockInsert).toHaveBeenCalledWith(expect.objectContaining({ user_id: null }));
  });

  it('logs but does not throw when the insert fails', async () => {
    mockInsert.mockResolvedValue({ error: { message: 'db down' } });
    await expect(track('user-1', 'subscribed')).resolves.toBeUndefined();
    expect(mockLogger.error).toHaveBeenCalledWith(
      'Error recording product event',
      expect.objectContaining({ name: 'subscribed', userId: 'user-1' })
    );
  });
});
