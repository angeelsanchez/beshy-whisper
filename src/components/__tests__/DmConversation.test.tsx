import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const { state } = vi.hoisted(() => ({ state: { hidden: false } }));

vi.mock('@/components/Avatar', () => ({ default: () => <span /> }));
vi.mock('@/components/DmMessage', () => ({ default: () => null }));
vi.mock('@/components/DmChatInput', () => ({ default: () => <textarea aria-label="Mensaje" /> }));
vi.mock('@/components/UserSafetyActions', () => ({
  default: (props: { targetUserId: string; targetName: string }) => <span data-testid="safety">{props.targetName}</span>,
}));
vi.mock('@/hooks/useDmChat', () => ({
  useDmChat: () => ({
    messages: [],
    loading: false,
    loadingMore: false,
    hasMore: false,
    sending: false,
    error: null,
    sendMessage: vi.fn(),
    loadMore: vi.fn(),
  }),
}));
vi.mock('@/hooks/useBlockedUsers', () => ({ useBlockedUsers: () => ({ isHidden: () => state.hidden }) }));

import DmConversation from '@/components/DmConversation';

const props = {
  conversationId: 'c1',
  otherUser: { id: 'u2', name: 'Ana', alias: 'ana', profile_photo_url: null },
  userId: 'u1',
  userName: null,
  userAlias: null,
  userPhotoUrl: null,
  onBack: vi.fn(),
};

describe('DmConversation safety', () => {
  beforeEach(() => {
    state.hidden = false;
  });

  it('offers report/block for the other user in the header', () => {
    render(<DmConversation {...props} />);
    expect(screen.getByTestId('safety').textContent).toBe('Ana');
    expect(screen.getByLabelText('Mensaje')).toBeTruthy();
  });

  it('replaces the input when the users are blocked', () => {
    state.hidden = true;
    render(<DmConversation {...props} />);
    expect(screen.queryByLabelText('Mensaje')).toBeNull();
    expect(screen.getByText('No podéis escribiros en esta conversación.')).toBeTruthy();
  });
});
