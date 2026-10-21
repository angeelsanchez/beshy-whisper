import { afterEach, describe, expect, it, vi } from 'vitest';
import { revealAndFocus } from '../scroll-helpers';

function makeElement(withScroll = true): HTMLElement {
  const element = document.createElement('p');
  element.tabIndex = -1;
  document.body.appendChild(element);
  if (withScroll) element.scrollIntoView = vi.fn();
  return element;
}

function mockMatchMedia(matches: boolean): void {
  window.matchMedia = vi.fn().mockReturnValue({ matches }) as unknown as typeof window.matchMedia;
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('revealAndFocus', () => {
  it('does nothing for a missing element', () => {
    expect(() => revealAndFocus(null)).not.toThrow();
  });

  it('focuses without scrolling by itself and centres the element smoothly', () => {
    mockMatchMedia(false);
    const element = makeElement();
    const focus = vi.spyOn(element, 'focus');
    revealAndFocus(element);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(element.scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
    expect(document.activeElement).toBe(element);
  });

  it('jumps instead of animating when reduced motion is requested', () => {
    mockMatchMedia(true);
    const element = makeElement();
    revealAndFocus(element);
    expect(element.scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'auto' });
  });

  it('tolerates environments without scrollIntoView or matchMedia', () => {
    (window as { matchMedia?: unknown }).matchMedia = undefined;
    const element = makeElement(false);
    expect(() => revealAndFocus(element)).not.toThrow();
    expect(document.activeElement).toBe(element);
  });
});
