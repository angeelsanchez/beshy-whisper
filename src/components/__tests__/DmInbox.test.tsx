import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import DmInbox from '@/components/DmInbox';
import type { ConversationListItem } from '@/types/dm';

vi.mock('@/components/Avatar', () => ({ default: () => <span /> }));

const { mockIsHidden } = vi.hoisted(() => ({ mockIsHidden: vi.fn((_id: string) => false) }));
vi.mock('@/hooks/useBlockedUsers', () => ({ useBlockedUsers: () => ({ isHidden: mockIsHidden }) }));

const conversation = {
  id: 'c1',
  otherUser: { id: 'u2', name: 'Ana', alias: 'ana', profilePhotoUrl: null },
  lastMessage: { content: 'Hola', senderId: 'u2' },
  lastMessageAt: new Date().toISOString(),
  unreadCount: 3,
} as unknown as ConversationListItem;

describe('DmInbox', () => {
  it('shows an unread dot without numbers', () => {
    render(<DmInbox conversations={[conversation]} loading={false} error={null} onSelectConversation={vi.fn()} />);
    expect(screen.getByRole('img', { name: 'Sin leer' })).toBeTruthy();
    expect(screen.queryByText('3')).toBeNull();
  });

  it('shows the empty state', () => {
    render(<DmInbox conversations={[]} loading={false} error={null} onSelectConversation={vi.fn()} />);
    expect(screen.getByText('No tienes conversaciones')).toBeTruthy();
  });

  it('hides conversations with blocked users', () => {
    mockIsHidden.mockImplementation((id: string) => id === 'u2');
    render(<DmInbox conversations={[conversation]} loading={false} error={null} onSelectConversation={vi.fn()} />);
    expect(screen.queryByText('Ana')).toBeNull();
    expect(screen.getByText('No tienes conversaciones')).toBeTruthy();
  });
});
