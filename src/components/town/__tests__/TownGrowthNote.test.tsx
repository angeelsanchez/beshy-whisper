import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import TownGrowthNote, { growthMessage } from '@/components/town/TownGrowthNote';
import type { TownGrowth } from '@/lib/town';
import { createFetchRouter } from './fetch-router';

const SESSION = '770e8400-e29b-41d4-a716-446655440002';
const growth: TownGrowth = {
  visible: true, buildingId: 'biblioteca', name: 'Biblioteca', minutes: 25, levelBefore: 1, levelAfter: 2, leveledUp: true, levelName: 'Biblioteca', lock: null,
};
let router: ReturnType<typeof createFetchRouter>;

beforeEach(() => {
  router = createFetchRouter();
  vi.stubGlobal('fetch', router.fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('growthMessage', () => {
  it('describes level-ups, plain growth and locked districts', () => {
    expect(growthMessage(growth)).toBe('Tu pueblo ha crecido: biblioteca, nivel 2.');
    expect(growthMessage({ ...growth, leveledUp: false })).toBe('Tu pueblo ha crecido: biblioteca.');
    expect(growthMessage({ ...growth, lock: 'plus' })).toBe('Este tiempo queda guardado en tu biblioteca. Con Plus se ve en tu pueblo.');
  });
});

describe('TownGrowthNote', () => {
  it('shows what grew with a link to the town', async () => {
    router.on(`GET /api/town/growth?sessionId=${SESSION}`, () => ({ status: 200, body: { growth } }));
    render(<TownGrowthNote sessionId={SESSION} />);
    expect(await screen.findByText('Tu pueblo ha crecido: biblioteca, nivel 2.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Ver tu pueblo' }).getAttribute('href')).toBe('/pueblo');
  });

  it('stays hidden in paper mode or on errors', async () => {
    router.on(`GET /api/town/growth?sessionId=${SESSION}`, () => ({ status: 200, body: { growth: { ...growth, visible: false } } }));
    const { container, unmount } = render(<TownGrowthNote sessionId={SESSION} />);
    await waitFor(() => expect(router.fetchMock).toHaveBeenCalled());
    expect(container.innerHTML).toBe('');
    unmount();
    const other = render(<TownGrowthNote sessionId="other" />);
    await waitFor(() => expect(router.fetchMock).toHaveBeenCalledTimes(2));
    expect(other.container.innerHTML).toBe('');
  });
});
