import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const api = vi.hoisted(() => ({ overview: vi.fn(), create: vi.fn(), update: vi.fn() }));

vi.mock('@/components/frogs/frog-api', async () => {
  const actual = await vi.importActual<typeof import('@/components/frogs/frog-api')>('@/components/frogs/frog-api');
  return { ...actual, frogApi: api };
});
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import FrogTodayCard from '../FrogTodayCard';
import { FrogApiError } from '@/components/frogs/frog-api';

const features = { branching: false, templates: false, reminder: false, history: false, share: false, review: false };
const frog = {
  id: 'f1', date: '2026-10-20', title: 'Llamar al banco', firstStep: 'Busca el número', barrier: null,
  status: 'pending' as const, firstStepDoneAt: null, doneAt: null, feeling: null, steps: [],
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('FrogTodayCard', () => {
  it('renders nothing if loading fails', async () => {
    api.overview.mockRejectedValue(new Error('x'));
    const { container } = render(<FrogTodayCard />);
    await waitFor(() => expect(api.overview).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('asks for today\'s frog and creates it with its 2-minute step', async () => {
    api.overview.mockResolvedValue({ today: null, tomorrow: null, features });
    api.create.mockResolvedValue(frog);
    render(<FrogTodayCard />);
    const title = await screen.findByLabelText('¿Cuál es tu sapo hoy?');
    expect(screen.getByRole('button', { name: 'Nombrar sapo' })).toBeDisabled();
    await userEvent.type(title, 'Llamar al banco');
    await userEvent.type(screen.getByLabelText('Primer paso de 2 minutos'), 'Busca el número');
    await userEvent.click(screen.getByRole('button', { name: 'Nombrar sapo' }));
    expect(api.create).toHaveBeenCalledWith({ title: 'Llamar al banco', firstStep: 'Busca el número', barrier: null, forDate: 'today' });
    expect(await screen.findByText('Llamar al banco')).toBeInTheDocument();
  });

  it('shows the server error when creation fails', async () => {
    api.overview.mockResolvedValue({ today: null, tomorrow: null, features });
    api.create.mockRejectedValue(new FrogApiError('Ya tienes un sapo para ese día', 409, false));
    render(<FrogTodayCard />);
    await userEvent.type(await screen.findByLabelText('¿Cuál es tu sapo hoy?'), 'x');
    await userEvent.type(screen.getByLabelText('Primer paso de 2 minutos'), 'y');
    await userEvent.click(screen.getByRole('button', { name: 'Nombrar sapo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ya tienes un sapo para ese día');
  });

  it('checks and unchecks the first step as a win', async () => {
    api.overview.mockResolvedValue({ today: frog, tomorrow: null, features });
    api.update.mockResolvedValueOnce({ ...frog, status: 'first_step' }).mockResolvedValueOnce(frog);
    render(<FrogTodayCard />);
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar primer paso como hecho' }));
    expect(api.update).toHaveBeenCalledWith('f1', { action: 'first_step_done' });
    expect(await screen.findByText('Primer paso hecho. Eso ya cuenta como victoria.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Desmarcar primer paso' }));
    expect(api.update).toHaveBeenLastCalledWith('f1', { action: 'undo_first_step' });
    expect(screen.getByRole('link', { name: 'Trocear' })).toHaveAttribute('href', '/sapo');
  });

  it('shows an error when the toggle fails and disables it once eaten', async () => {
    api.overview.mockResolvedValue({ today: frog, tomorrow: null, features });
    api.update.mockRejectedValue(new Error('x'));
    const { unmount } = render(<FrogTodayCard />);
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar primer paso como hecho' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    unmount();

    api.overview.mockResolvedValue({ today: { ...frog, status: 'done' }, tomorrow: null, features });
    render(<FrogTodayCard />);
    expect(await screen.findByRole('button', { name: 'Desmarcar primer paso' })).toBeDisabled();
    expect(screen.getByText('Sapo comido.')).toBeInTheDocument();
  });

  it('offers the 2 minute timer only while the first step is pending', async () => {
    api.overview.mockResolvedValue({ today: frog, tomorrow: null, features });
    const { unmount } = render(<FrogTodayCard />);
    expect(await screen.findByRole('button', { name: 'Empezar 2 min' })).toBeInTheDocument();
    unmount();
    api.overview.mockResolvedValue({ today: { ...frog, status: 'first_step' }, tomorrow: null, features });
    render(<FrogTodayCard />);
    await screen.findByRole('button', { name: 'Desmarcar primer paso' });
    expect(screen.queryByRole('button', { name: 'Empezar 2 min' })).not.toBeInTheDocument();
  });
});
