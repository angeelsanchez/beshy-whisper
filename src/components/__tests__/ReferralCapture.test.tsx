import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import ReferralCapture from '../ReferralCapture';

const mockFetch = vi.fn();

describe('ReferralCapture', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
    mockFetch.mockResolvedValue({ ok: true });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.replaceState(null, '', '/');
  });

  it('does nothing without a ref param', () => {
    window.history.replaceState(null, '', '/precios');
    render(<ReferralCapture />);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('captures the code and strips it from the URL', () => {
    window.history.replaceState(null, '', '/precios?ref=LUCIA10&utm=x#planes');
    render(<ReferralCapture />);
    expect(mockFetch).toHaveBeenCalledWith('/api/referrals/capture', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ code: 'LUCIA10' }),
    }));
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/precios?utm=x#planes');
  });

  it('swallows network failures', async () => {
    mockFetch.mockRejectedValueOnce(new Error('offline'));
    window.history.replaceState(null, '', '/?ref=LUCIA10');
    expect(() => render(<ReferralCapture />)).not.toThrow();
  });
});
