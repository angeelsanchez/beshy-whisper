import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

const logger = vi.hoisted(() => ({ warn: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger }));

import { isWakeLockSupported, useWakeLock } from '../useWakeLock';
import { FOCUS_WAKE_LOCK_KEY } from '../focus-cues';

type Listener = () => void;

function fakeSentinel() {
  const listeners: Listener[] = [];
  return {
    released: false,
    release: vi.fn(async function release(this: { released: boolean }) { this.released = true; }),
    addEventListener: (_: string, fn: Listener) => listeners.push(fn),
    fireRelease: () => listeners.forEach((fn) => fn()),
  };
}

let visibility: DocumentVisibilityState = 'visible';
let sentinels: ReturnType<typeof fakeSentinel>[] = [];
const request = vi.fn();

function setVisibility(state: DocumentVisibilityState): void {
  visibility = state;
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  visibility = 'visible';
  sentinels = [];
  request.mockImplementation(async () => {
    const s = fakeSentinel();
    sentinels.push(s);
    return s;
  });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
});

afterEach(() => {
  Reflect.deleteProperty(navigator, 'wakeLock');
});

describe('useWakeLock', () => {
  it('is unsupported without the API, so the toggle hides', async () => {
    Reflect.deleteProperty(navigator, 'wakeLock');
    expect(isWakeLockSupported()).toBe(false);
    const { result } = renderHook(() => useWakeLock(true));
    await waitFor(() => expect(result.current.supported).toBe(false));
    act(() => result.current.setEnabled(true));
    expect(request).not.toHaveBeenCalled();
  });

  it('does nothing until enabled, then holds the lock and remembers the choice', async () => {
    const { result } = renderHook(() => useWakeLock(true));
    await waitFor(() => expect(result.current.supported).toBe(true));
    expect(result.current.enabled).toBe(false);
    expect(request).not.toHaveBeenCalled();

    act(() => result.current.setEnabled(true));
    await waitFor(() => expect(request).toHaveBeenCalledWith('screen'));
    expect(localStorage.getItem(FOCUS_WAKE_LOCK_KEY)).toBe('on');

    act(() => result.current.setEnabled(false));
    await waitFor(() => expect(sentinels[0].release).toHaveBeenCalled());
  });

  it('re-acquires when the page becomes visible again after the browser released it', async () => {
    localStorage.setItem(FOCUS_WAKE_LOCK_KEY, 'on');
    renderHook(() => useWakeLock(true));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));

    visibility = 'hidden';
    act(() => sentinels[0].fireRelease());
    act(() => setVisibility('hidden'));
    expect(request).toHaveBeenCalledTimes(1);
    act(() => setVisibility('visible'));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  });

  it('does not request twice while a lock is held', async () => {
    localStorage.setItem(FOCUS_WAKE_LOCK_KEY, 'on');
    renderHook(() => useWakeLock(true));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    act(() => setVisibility('visible'));
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('releases when the session stops running and on unmount', async () => {
    localStorage.setItem(FOCUS_WAKE_LOCK_KEY, 'on');
    const { rerender, unmount } = renderHook(({ active }) => useWakeLock(active), { initialProps: { active: true } });
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    rerender({ active: false });
    expect(sentinels[0].release).toHaveBeenCalled();
    rerender({ active: true });
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    unmount();
    expect(sentinels[1].release).toHaveBeenCalled();
  });

  it('releases a lock that arrives after unmount and logs refused requests', async () => {
    localStorage.setItem(FOCUS_WAKE_LOCK_KEY, 'on');
    let resolveLate: (s: ReturnType<typeof fakeSentinel>) => void = () => undefined;
    request.mockImplementationOnce(() => new Promise((resolve) => { resolveLate = resolve; }));
    const { unmount } = renderHook(() => useWakeLock(true));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    unmount();
    const late = fakeSentinel();
    await act(async () => resolveLate(late));
    expect(late.release).toHaveBeenCalled();

    request.mockRejectedValueOnce(new Error('NotAllowedError')).mockRejectedValueOnce('raw');
    const first = renderHook(() => useWakeLock(true));
    await waitFor(() => expect(logger.warn).toHaveBeenCalledWith('Screen wake lock request failed', { detail: 'NotAllowedError' }));
    first.unmount();
    renderHook(() => useWakeLock(true));
    await waitFor(() => expect(logger.warn).toHaveBeenCalledWith('Screen wake lock request failed', { detail: 'raw' }));
  });
});
