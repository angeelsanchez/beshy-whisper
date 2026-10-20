import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import FocusFinishSheet from '@/components/focus/FocusFinishSheet';
import type { FocusSessionView } from '@/lib/focus-sessions';

const session: FocusSessionView = {
  id: '770e8400-e29b-41d4-a716-446655440002', kind: 'lectura', plannedMinutes: 25, startedAt: '2026-10-21T09:00:00Z', pausedMs: 0,
  pausedAt: null, status: 'finished', endedAt: '2026-10-21T09:25:00Z', validMinutes: 25, note: null, habitId: null,
};
const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('FocusFinishSheet town growth', () => {
  it('shows "Tu pueblo ha crecido" with a link after a session that counted', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ growth: { visible: true, buildingId: 'biblioteca', name: 'Biblioteca', minutes: 25, levelBefore: 0, levelAfter: 0, leveledUp: false, levelName: 'Solar', lock: null } }),
    });
    render(<FocusFinishSheet session={session} capReached={false} busy={false} error={null} onSubmit={vi.fn()} onClose={vi.fn()} />);
    expect(await screen.findByText('Tu pueblo ha crecido: biblioteca.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Ver tu pueblo' }).getAttribute('href')).toBe('/pueblo');
    expect(fetchMock.mock.calls[0][0]).toBe(`/api/town/growth?sessionId=${session.id}`);
  });

  it('does not ask the town when the session did not count', () => {
    render(<FocusFinishSheet session={{ ...session, validMinutes: 0 }} capReached={false} busy={false} error={null} onSubmit={vi.fn()} onClose={vi.fn()} />);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByText(/Tu pueblo ha crecido/)).toBeNull();
  });
});
