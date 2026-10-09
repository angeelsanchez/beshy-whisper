import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useInstallNotice } from '../InstallPrompt';
import { APP_VISIT_COUNT_KEY, INSTALL_PROMPT_MIN_VISITS } from '@/lib/constants';

function fireInstallPrompt(): void {
  const event = new Event('beforeinstallprompt', { cancelable: true });
  Object.assign(event, { prompt: vi.fn().mockResolvedValue(undefined), userChoice: Promise.resolve({ outcome: 'dismissed' }) });
  act(() => {
    globalThis.dispatchEvent(event);
  });
}

describe('useInstallNotice', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
  });

  it('stays hidden before the minimum number of visits', () => {
    localStorage.setItem(APP_VISIT_COUNT_KEY, String(INSTALL_PROMPT_MIN_VISITS - 2));
    const { result } = renderHook(() => useInstallNotice());
    fireInstallPrompt();
    expect(result.current).toBeNull();
  });

  it('shows from the third visit once the browser offers the install prompt', () => {
    localStorage.setItem(APP_VISIT_COUNT_KEY, String(INSTALL_PROMPT_MIN_VISITS - 1));
    const { result } = renderHook(() => useInstallNotice());
    expect(result.current).toBeNull();
    fireInstallPrompt();
    expect(result.current?.id).toBe('install');
    expect(result.current?.action?.label).toBe('Instalar');
  });

  it('counts a visit only once per session', () => {
    renderHook(() => useInstallNotice());
    renderHook(() => useInstallNotice());
    expect(localStorage.getItem(APP_VISIT_COUNT_KEY)).toBe('1');
  });

  it('dismisses with the existing session key', () => {
    localStorage.setItem(APP_VISIT_COUNT_KEY, String(INSTALL_PROMPT_MIN_VISITS));
    const { result } = renderHook(() => useInstallNotice());
    fireInstallPrompt();
    act(() => result.current?.onDismiss?.());
    expect(sessionStorage.getItem('installPromptDismissed')).toBe('true');
    expect(result.current).toBeNull();
  });

  it('never shows when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => useInstallNotice());
    fireInstallPrompt();
    expect(result.current).toBeNull();
    vi.restoreAllMocks();
  });
});
