import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const api = vi.hoisted(() => ({ overview: vi.fn(), create: vi.fn(), remove: vi.fn(), update: vi.fn() }));

vi.mock('@/components/frogs/frog-api', async () => {
  const actual = await vi.importActual<typeof import('@/components/frogs/frog-api')>('@/components/frogs/frog-api');
  return { ...actual, frogApi: api };
});
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/components/frogs/FrogReminderSettings', () => ({ default: () => <div>reminder-section</div> }));
vi.mock('@/components/frogs/FrogShareSection', () => ({ default: () => <div>share-section</div> }));
vi.mock('@/components/frogs/FrogWeeklyReview', () => ({
  default: ({ refreshKey }: { refreshKey?: number }) => <div data-refresh-key={refreshKey}>review-section</div>,
}));
vi.mock('@/components/frogs/FrogHistory', () => ({ default: () => <div>history-section</div> }));

import SapoView from '../SapoView';

const features = { branching: true, templates: true, reminder: true, history: true, share: true, review: true };
const frog = {
  id: 'f1', date: '2026-10-20', title: 'Informe', firstStep: 'Abre el doc', barrier: null, status: 'pending',
  firstStepDoneAt: null, doneAt: null, feeling: null, steps: [],
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('SapoView', () => {
  it('shows an error when loading fails', async () => {
    api.overview.mockRejectedValue(new Error('x'));
    render(<SapoView />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cargar tu sapo');
  });

  it('creates today\'s frog with a barrier and renders all sections', async () => {
    api.overview.mockResolvedValue({ today: null, tomorrow: null, features });
    api.create.mockResolvedValue(frog);
    render(<SapoView />);
    await userEvent.type(await screen.findByLabelText('¿Cuál es tu sapo hoy?'), 'Informe');
    await userEvent.type(screen.getByLabelText('Primer paso de 2 minutos'), 'Abre el doc');
    await userEvent.click(screen.getByRole('button', { name: 'Es enorme' }));
    await userEvent.click(screen.getByRole('button', { name: 'Nombrar sapo' }));
    expect(api.create).toHaveBeenCalledWith({ title: 'Informe', firstStep: 'Abre el doc', barrier: 'enorme', forDate: 'today' });
    expect(await screen.findByRole('button', { name: 'Me lo he comido' })).toBeInTheDocument();
    for (const section of ['reminder-section', 'share-section', 'review-section', 'history-section']) {
      expect(screen.getByText(section)).toBeInTheDocument();
    }
  });

  it('prepares tomorrow\'s frog and shows it', async () => {
    api.overview.mockResolvedValue({ today: frog, tomorrow: null, features });
    api.create.mockResolvedValue({ ...frog, id: 'f2', date: '2026-10-21', title: 'Llamar', firstStep: 'Busca el número' });
    render(<SapoView />);
    await userEvent.click(await screen.findByRole('button', { name: 'Preparar el sapo de mañana' }));
    await userEvent.type(screen.getByLabelText('¿Cuál será tu sapo mañana?'), 'Llamar');
    await userEvent.type(screen.getByLabelText('Primer paso de 2 minutos'), 'Busca el número');
    await userEvent.click(screen.getByRole('button', { name: 'Nombrar sapo' }));
    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ forDate: 'tomorrow' }));
    expect(await screen.findByText('Llamar')).toBeInTheDocument();
  });

  it('returns to the create form after deleting today\'s frog', async () => {
    api.overview.mockResolvedValue({ today: frog, tomorrow: { ...frog, id: 'f2', title: 'Mañana' }, features });
    api.remove.mockResolvedValue({});
    render(<SapoView />);
    expect(await screen.findByText('Mañana')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Quitar sapo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Quitar' }));
    expect(await screen.findByLabelText('¿Cuál es tu sapo hoy?')).toBeInTheDocument();
  });

  it('refreshes the weekly review after the frog changes', async () => {
    api.overview.mockResolvedValue({ today: frog, tomorrow: null, features });
    api.update.mockResolvedValue({ ...frog, status: 'done' });
    render(<SapoView />);
    const review = await screen.findByText('review-section');
    expect(review).toHaveAttribute('data-refresh-key', '0');
    await userEvent.click(screen.getByRole('button', { name: 'Me lo he comido' }));
    expect(await screen.findByText('Sapo comido.')).toBeInTheDocument();
    expect(screen.getByText('review-section')).toHaveAttribute('data-refresh-key', '1');
  });
});
