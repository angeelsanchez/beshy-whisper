import { describe, it, expect, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { act, renderHook } from '@testing-library/react';
import { useIsTwa } from '@/hooks/useIsTwa';
import { TWA_COOKIE_NAME, persistTwa } from '@/lib/twa';

beforeEach(() => {
  document.cookie = `${TWA_COOKIE_NAME}=; Path=/; Max-Age=0`;
  sessionStorage.clear();
  window.history.replaceState({}, '', '/');
});

describe('useIsTwa', () => {
  it('is false on a normal visit', () => {
    const { result } = renderHook(() => useIsTwa());
    expect(result.current).toBe(false);
  });

  it('is true when the TWA flag was persisted earlier', () => {
    persistTwa();
    const { result } = renderHook(() => useIsTwa());
    expect(result.current).toBe(true);
  });

  it('is true on a ?source=twa launch', () => {
    window.history.replaceState({}, '', '/?source=twa');
    const { result } = renderHook(() => useIsTwa());
    expect(result.current).toBe(true);
  });

  it('updates when the flag is persisted after mount', () => {
    const { result } = renderHook(() => useIsTwa());
    expect(result.current).toBe(false);
    act(() => persistTwa());
    expect(result.current).toBe(true);
  });

  it('is false when rendered on the server, even with the flag set', () => {
    persistTwa();
    function Probe(): React.ReactElement {
      return createElement('span', null, String(useIsTwa()));
    }
    expect(renderToString(createElement(Probe))).toContain('false');
  });
});
