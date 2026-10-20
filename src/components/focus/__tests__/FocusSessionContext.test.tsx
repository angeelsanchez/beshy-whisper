import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: () => ({ session: { user: { id: 'u1' } } }) }));
const useFocusSession = vi.hoisted(() => vi.fn((enabled: boolean) => ({ enabledFlag: enabled, open: null })));
vi.mock('@/components/focus/useFocusSession', () => ({ useFocusSession }));

import { FocusSessionProvider, useFocusViewPresence, useSharedFocusSession } from '../FocusSessionContext';

function Probe(): React.ReactElement {
  const shared = useSharedFocusSession();
  return <p>views:{shared?.visibleViews ?? 'none'}</p>;
}

function View(): null {
  useFocusViewPresence();
  return null;
}

describe('FocusSessionProvider', () => {
  it('shares one focus session and counts mounted focus views', () => {
    const { rerender } = render(
      <FocusSessionProvider>
        <Probe />
        <View />
      </FocusSessionProvider>,
    );
    expect(useFocusSession).toHaveBeenCalledWith(true);
    expect(screen.getByText('views:1')).toBeDefined();
    rerender(
      <FocusSessionProvider>
        <Probe />
      </FocusSessionProvider>,
    );
    expect(screen.getByText('views:0')).toBeDefined();
  });

  it('returns null outside the provider and presence is a no-op', () => {
    render(
      <>
        <Probe />
        <View />
      </>,
    );
    expect(screen.getByText('views:none')).toBeDefined();
  });
});
