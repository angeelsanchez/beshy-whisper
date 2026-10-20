import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

const { mockUseAuthSession } = vi.hoisted(() => ({ mockUseAuthSession: vi.fn() }));
vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: mockUseAuthSession }));

import { useHabitLinks } from '../useHabitLinks';

const USER = 'u1';
const fetchMock = vi.fn();
globalThis.fetch = fetchMock;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const link = (overrides: Record<string, unknown>) => ({
  id: 'l1',
  status: 'accepted',
  requester_id: USER,
  responder_id: 'u2',
  ...overrides,
});

async function renderLoaded(links: unknown[] = []) {
  fetchMock.mockResolvedValueOnce(jsonResponse({ links }));
  const hook = renderHook(() => useHabitLinks());
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
}

beforeEach(() => {
  fetchMock.mockReset();
  mockUseAuthSession.mockReturnValue({ session: { user: { id: USER } } });
});

describe('useHabitLinks', () => {
  it('does not fetch without a session', async () => {
    mockUseAuthSession.mockReturnValue({ session: null });
    const { result } = renderHook(() => useHabitLinks());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('splits links into pending received, pending sent and active', async () => {
    const { result } = await renderLoaded([
      link({ id: 'a' }),
      link({ id: 'b', status: 'pending', requester_id: 'u2', responder_id: USER }),
      link({ id: 'c', status: 'pending' }),
    ]);
    expect(result.current.activeLinks.map((l) => l.id)).toEqual(['a']);
    expect(result.current.pendingReceived.map((l) => l.id)).toEqual(['b']);
    expect(result.current.pendingSent.map((l) => l.id)).toEqual(['c']);
  });

  it('keeps links empty when the list request fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 500));
    const { result } = renderHook(() => useHabitLinks());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.links).toEqual([]);
  });

  it('survives a network error on the list', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useHabitLinks());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.links).toEqual([]);
  });

  it('requests a link and refetches on success', async () => {
    const { result } = await renderLoaded();
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true }));
    fetchMock.mockResolvedValueOnce(jsonResponse({ links: [link({})] }));
    let outcome = '';
    await act(async () => {
      outcome = await result.current.requestLink('u2', 'h1', 'hola');
    });
    expect(outcome).toBe('ok');
    expect(fetchMock).toHaveBeenCalledWith('/api/habits/links/request', expect.objectContaining({ method: 'POST' }));
    expect(result.current.links).toHaveLength(1);
    expect(result.current.upgradeMessage).toBeNull();
  });

  it('returns upgrade and exposes the server message on a 403 upgradeRequired request', async () => {
    const { result } = await renderLoaded();
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'Con Base tienes 1 partner.', upgradeRequired: true }, 403));
    let outcome = '';
    await act(async () => {
      outcome = await result.current.requestLink('u2', 'h1');
    });
    expect(outcome).toBe('upgrade');
    expect(result.current.upgradeMessage).toBe('Con Base tienes 1 partner.');
    act(() => result.current.dismissUpgrade());
    expect(result.current.upgradeMessage).toBeNull();
  });

  it('returns failed on other errors without an upgrade prompt', async () => {
    const { result } = await renderLoaded();
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'Forbidden' }, 403));
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    let first = '';
    let second = '';
    await act(async () => {
      first = await result.current.requestLink('u2', 'h1');
      second = await result.current.requestLink('u2', 'h1');
    });
    expect([first, second]).toEqual(['failed', 'failed']);
    expect(result.current.upgradeMessage).toBeNull();
  });

  it('accepts a link, refetches and notifies habit listeners', async () => {
    const { result } = await renderLoaded();
    const listener = vi.fn();
    globalThis.addEventListener('habits-changed', listener);
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true }));
    fetchMock.mockResolvedValueOnce(jsonResponse({ links: [] }));
    let outcome = '';
    await act(async () => {
      outcome = await result.current.respondToLink('l1', 'accept');
    });
    globalThis.removeEventListener('habits-changed', listener);
    expect(outcome).toBe('ok');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('shows the upgrade prompt when accepting goes over the plan limit', async () => {
    const { result } = await renderLoaded();
    fetchMock.mockResolvedValueOnce(jsonResponse({ upgradeRequired: true }, 403));
    let outcome = '';
    await act(async () => {
      outcome = await result.current.respondToLink('l1', 'accept');
    });
    expect(outcome).toBe('upgrade');
    expect(result.current.upgradeMessage).toBe('Mejora tu plan para usar esta función.');
  });

  it('returns failed when responding fails', async () => {
    const { result } = await renderLoaded();
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 500));
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    const outcomes: string[] = [];
    await act(async () => {
      outcomes.push(await result.current.respondToLink('l1', 'decline'));
      outcomes.push(await result.current.respondToLink('l1', 'decline'));
    });
    expect(outcomes).toEqual(['failed', 'failed']);
  });

  it('deletes a link locally on success and reports failures', async () => {
    const { result } = await renderLoaded([link({ id: 'a' }), link({ id: 'b' })]);
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true }));
    let deleted = false;
    await act(async () => {
      deleted = await result.current.deleteLink('a');
    });
    expect(deleted).toBe(true);
    expect(result.current.links.map((l) => l.id)).toEqual(['b']);

    fetchMock.mockResolvedValueOnce(jsonResponse({}, 500));
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    const results: boolean[] = [];
    await act(async () => {
      results.push(await result.current.deleteLink('b'));
      results.push(await result.current.deleteLink('b'));
    });
    expect(results).toEqual([false, false]);
  });
});
