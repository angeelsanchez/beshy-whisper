import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const { mockFetchOwnEntries, anonCalls, anonRows, sessionValue } = vi.hoisted(() => ({
  mockFetchOwnEntries: vi.fn(),
  anonCalls: [] as Array<{ method: string; args: unknown[] }>,
  anonRows: { data: [] as unknown[] },
  sessionValue: { session: { user: { id: 'author-1' } } as { user: { id: string } } | null },
}));

vi.mock('@/lib/own-entries-client', () => ({ fetchOwnEntries: mockFetchOwnEntries }));
vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: () => sessionValue }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/supabase', () => {
  const builder: Record<string, unknown> = {};
  for (const m of ['from', 'select', 'eq']) {
    builder[m] = (...args: unknown[]) => { anonCalls.push({ method: m, args }); return builder; };
  }
  builder.order = (...args: unknown[]) => {
    anonCalls.push({ method: 'order', args });
    return Promise.resolve({ data: anonRows.data, error: null });
  };
  return { supabase: builder };
});

import ObjectivesList from '../ObjectivesList';

const ENTRY = '550e8400-e29b-41d4-a716-446655440001';

describe('ObjectivesList · reads', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    anonCalls.length = 0;
    anonRows.data = [];
    sessionValue.session = { user: { id: 'author-1' } };
  });

  it('reads the author\'s private-entry objectives through the API (the anon key cannot see them)', async () => {
    mockFetchOwnEntries.mockResolvedValue({
      entries: [{ id: ENTRY, objectives: [{ id: 'o1', entry_id: ENTRY, text: 'Meditar', done: true }] }],
      windowStart: null,
    });

    render(<ObjectivesList entryId={ENTRY} authorId="author-1" isPrivate />);

    expect(await screen.findByRole('checkbox', { name: 'Meditar' })).toBeChecked();
    expect(mockFetchOwnEntries).toHaveBeenCalledWith({ fields: 'list', entryId: ENTRY, limit: 1 });
    expect(anonCalls).toEqual([]);
  });

  it('renders nothing when the API finds no such own entry', async () => {
    mockFetchOwnEntries.mockResolvedValue({ entries: [], windowStart: null });
    const { container } = render(<ObjectivesList entryId={ENTRY} authorId="author-1" isPrivate />);
    await vi.waitFor(() => expect(mockFetchOwnEntries).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('keeps public entries on the anon key, with explicit columns', async () => {
    anonRows.data = [{ id: 'o2', text: 'Correr', done: false }];

    render(<ObjectivesList entryId={ENTRY} authorId="author-1" />);

    expect(await screen.findByRole('checkbox', { name: 'Correr' })).not.toBeChecked();
    expect(mockFetchOwnEntries).not.toHaveBeenCalled();
    expect(anonCalls).toContainEqual({ method: 'select', args: ['id, text, done'] });
    expect(anonCalls).toContainEqual({ method: 'eq', args: ['entry_id', ENTRY] });
  });

  it('never uses the own-entries API for someone else\'s private entry', async () => {
    sessionValue.session = { user: { id: 'viewer-2' } };
    render(<ObjectivesList entryId={ENTRY} authorId="author-1" isPrivate />);
    await vi.waitFor(() => expect(anonCalls.length).toBeGreaterThan(0));
    expect(mockFetchOwnEntries).not.toHaveBeenCalled();
  });
});
