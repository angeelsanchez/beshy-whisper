import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import TwaDetector from '@/components/TwaDetector';
import { TWA_COOKIE_NAME, TWA_STORAGE_KEY } from '@/lib/twa';

beforeEach(() => {
  document.cookie = `${TWA_COOKIE_NAME}=; Path=/; Max-Age=0`;
  sessionStorage.clear();
  window.history.replaceState({}, '', '/');
});

describe('TwaDetector', () => {
  it('renders nothing', () => {
    const { container } = render(<TwaDetector />);
    expect(container).toBeEmptyDOMElement();
  });

  it('persists the flag on a TWA launch', () => {
    window.history.replaceState({}, '', '/?source=twa');
    render(<TwaDetector />);
    expect(sessionStorage.getItem(TWA_STORAGE_KEY)).toBe('1');
    expect(document.cookie).toContain(`${TWA_COOKIE_NAME}=1`);
  });

  it('leaves a normal visit untouched', () => {
    render(<TwaDetector />);
    expect(sessionStorage.getItem(TWA_STORAGE_KEY)).toBeNull();
    expect(document.cookie).not.toContain(TWA_COOKIE_NAME);
  });
});
