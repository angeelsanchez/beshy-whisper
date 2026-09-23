import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useReferralDashboard } from '../useReferralDashboard';

const mockFetch = vi.fn();
const BASE = {
  inviteCode: null, inviteUrl: null, invitedActivated: 0, rewardsThisYear: 0, rewardsCap: 6, rewardActiveUntil: null, affiliate: null,
};

function respond(body: unknown, ok = true): void {
  mockFetch.mockResolvedValueOnce({ ok, json: () => Promise.resolve(body) });
}

describe('useReferralDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('loads the dashboard', async () => {
    respond(BASE);
    const { result } = renderHook(() => useReferralDashboard());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual(BASE);
  });

  it('reports load failures but ignores aborts', async () => {
    respond({}, false);
    const { result } = renderHook(() => useReferralDashboard());
    await waitFor(() => expect(result.current.error).toBe('No se pudo cargar tu información de invitaciones'));

    const abort = new Error('aborted');
    abort.name = 'AbortError';
    mockFetch.mockRejectedValueOnce(abort);
    const second = renderHook(() => useReferralDashboard());
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    expect(second.result.current.error).toBeNull();
  });

  it('creates an invite link', async () => {
    respond(BASE);
    const { result } = renderHook(() => useReferralDashboard());
    await waitFor(() => expect(result.current.loading).toBe(false));

    respond({ inviteCode: 'AMIGO-ABC123', inviteUrl: 'https://x/?ref=AMIGO-ABC123' });
    await act(async () => { await result.current.createInviteLink(); });
    expect(result.current.data?.inviteUrl).toBe('https://x/?ref=AMIGO-ABC123');
    expect(mockFetch).toHaveBeenLastCalledWith('/api/referrals/me', { method: 'POST' });
  });

  it('reports creation errors and keeps null data untouched', async () => {
    respond({}, false);
    const { result } = renderHook(() => useReferralDashboard());
    await waitFor(() => expect(result.current.loading).toBe(false));

    respond({ inviteCode: 'X', inviteUrl: 'y' });
    await act(async () => { await result.current.createInviteLink(); });
    expect(result.current.data).toBeNull();

    respond({}, false);
    await act(async () => { await result.current.createInviteLink(); });
    expect(result.current.error).toBe('No se pudo crear tu enlace');
  });
});
