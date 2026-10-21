import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const api = vi.hoisted(() => ({
  reminder: vi.fn(),
  saveReminder: vi.fn(),
  share: vi.fn(),
  invite: vi.fn(),
  updateShare: vi.fn(),
  endShare: vi.fn(),
  review: vi.fn(),
  history: vi.fn(),
}));
const logger = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }));

vi.mock('@/components/frogs/frog-api', async () => {
  const actual = await vi.importActual<typeof import('@/components/frogs/frog-api')>('@/components/frogs/frog-api');
  return { ...actual, frogApi: api };
});
vi.mock('@/lib/logger', () => ({ logger }));

import FrogReminderSettings from '../FrogReminderSettings';
import FrogShareSection from '../FrogShareSection';
import FrogWeeklyReview from '../FrogWeeklyReview';
import FrogHistory from '../FrogHistory';
import { FrogApiError } from '@/components/frogs/frog-api';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('FrogReminderSettings', () => {
  it('shows the locked note on Base when disabled', async () => {
    api.reminder.mockResolvedValue({ enabled: false, time: '08:00' });
    render(<FrogReminderSettings allowed={false} />);
    expect(await screen.findByText('El recordatorio matinal está en Plus.')).toBeInTheDocument();
  });

  it('lets a downgraded user turn an active reminder off', async () => {
    api.reminder.mockResolvedValue({ enabled: true, time: '07:00' });
    api.saveReminder.mockResolvedValue({ enabled: false, time: '07:00' });
    render(<FrogReminderSettings allowed={false} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Desactivar' }));
    expect(api.saveReminder).toHaveBeenCalledWith({ enabled: false, time: '07:00' });
  });

  it('enables, changes the time and saves', async () => {
    api.reminder.mockResolvedValue({ enabled: false, time: '08:00' });
    api.saveReminder.mockImplementation(async (s: unknown) => s);
    render(<FrogReminderSettings allowed />);
    await userEvent.click(await screen.findByRole('button', { name: 'Activar' }));
    expect(api.saveReminder).toHaveBeenCalledWith({ enabled: true, time: '08:00' });
    const time = screen.getByLabelText('Hora');
    await userEvent.clear(time);
    await userEvent.type(time, '07:30');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar hora' }));
    expect(api.saveReminder).toHaveBeenLastCalledWith({ enabled: true, time: '07:30' });
    expect(await screen.findByRole('status')).toHaveTextContent('Guardado.');
  });

  it('shows save and load errors', async () => {
    api.reminder.mockRejectedValueOnce(new Error('x'));
    const { unmount } = render(<FrogReminderSettings allowed />);
    await waitFor(() => expect(logger.warn).toHaveBeenCalled());
    unmount();

    api.reminder.mockResolvedValue({ enabled: false, time: '08:00' });
    api.saveReminder.mockRejectedValue(new FrogApiError('Elige una hora', 400, false));
    render(<FrogReminderSettings allowed />);
    await userEvent.click(await screen.findByRole('button', { name: 'Activar' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Elige una hora');
  });
});

describe('FrogShareSection', () => {
  const partner = { id: 'p', name: 'Bea' };
  const shareBase = { id: 's', role: 'owner', status: 'accepted', active: true, partner, mySharesContent: false, partnerFrog: null };

  it('locks inviting on non-Pro plans', async () => {
    api.share.mockResolvedValue({ share: null, candidates: [], canInvite: false });
    render(<FrogShareSection />);
    expect(await screen.findByText('Compartir el sapo con un partner está en Pro.')).toBeInTheDocument();
  });

  it('asks for a habit partner first', async () => {
    api.share.mockResolvedValue({ share: null, candidates: [], canInvite: true });
    render(<FrogShareSection />);
    expect(await screen.findByText('Necesitas un partner de hábito para compartir tu sapo.')).toBeInTheDocument();
  });

  it('invites a candidate and reloads', async () => {
    api.share.mockResolvedValue({ share: null, candidates: [partner], canInvite: true });
    api.invite.mockResolvedValue({});
    render(<FrogShareSection />);
    await userEvent.click(await screen.findByRole('button', { name: 'Compartir con Bea' }));
    expect(api.invite).toHaveBeenCalledWith('p');
    await waitFor(() => expect(api.share).toHaveBeenCalledTimes(2));
  });

  it('lets the invited partner accept or decline', async () => {
    api.share.mockResolvedValue({ share: { ...shareBase, role: 'partner', status: 'pending' }, candidates: [], canInvite: false });
    api.updateShare.mockResolvedValue({});
    api.endShare.mockResolvedValue({});
    render(<FrogShareSection />);
    await userEvent.click(await screen.findByRole('button', { name: 'Aceptar' }));
    expect(api.updateShare).toHaveBeenCalledWith({ action: 'accept' });
    await userEvent.click(screen.getByRole('button', { name: 'Rechazar' }));
    expect(api.endShare).toHaveBeenCalled();
  });

  it('shows the waiting state for the owner', async () => {
    api.share.mockResolvedValue({ share: { ...shareBase, status: 'pending' }, candidates: [], canInvite: true });
    render(<FrogShareSection />);
    expect(await screen.findByText('Esperando a que Bea acepte.')).toBeInTheDocument();
  });

  it('shows the partner status, title when shared, and toggles my content', async () => {
    api.share.mockResolvedValue({ share: { ...shareBase, partnerFrog: { status: 'first_step', title: 'Llamar' } }, candidates: [], canInvite: true });
    api.updateShare.mockResolvedValue({});
    render(<FrogShareSection />);
    expect(await screen.findByText(/Primer paso hecho/)).toBeInTheDocument();
    expect(screen.getByText('Llamar')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mostrar el título de mi sapo a Bea' }));
    expect(api.updateShare).toHaveBeenCalledWith({ sharesContent: true });
  });

  it('shows "sin sapo" without a partner frog and the paused state', async () => {
    api.share.mockResolvedValueOnce({ share: shareBase, candidates: [], canInvite: true });
    const { unmount } = render(<FrogShareSection />);
    expect(await screen.findByText(/Sin sapo hoy/)).toBeInTheDocument();
    unmount();
    api.share.mockResolvedValueOnce({ share: { ...shareBase, active: false }, candidates: [], canInvite: false });
    render(<FrogShareSection />);
    expect(await screen.findByText(/En pausa/)).toBeInTheDocument();
  });

  it('shows operation errors and logs load errors', async () => {
    api.share.mockResolvedValue({ share: shareBase, candidates: [], canInvite: true });
    api.endShare.mockRejectedValue(new FrogApiError('No encontrado', 404, false));
    const { unmount } = render(<FrogShareSection />);
    await userEvent.click(await screen.findByRole('button', { name: 'Dejar de compartir' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No encontrado');
    unmount();
    api.share.mockRejectedValue(new Error('x'));
    render(<FrogShareSection />);
    await waitFor(() => expect(logger.warn).toHaveBeenCalled());
  });
});

describe('FrogWeeklyReview', () => {
  const review = { weekStart: '2026-10-19', weekEnd: '2026-10-25', named: 3, firstSteps: 3, eaten: 2, topBarrier: null, bestFirstStep: null };

  it('is locked below Pro', () => {
    render(<FrogWeeklyReview allowed={false} />);
    expect(screen.getByText('La revisión semanal está en Pro.')).toBeInTheDocument();
    expect(api.review).not.toHaveBeenCalled();
  });

  it('shows the Sunday review with highlights', async () => {
    api.review.mockResolvedValue({
      isSunday: true,
      review: { ...review, topBarrier: { barrier: 'miedo', label: 'Me da miedo hacerlo mal', count: 2 }, bestFirstStep: { text: 'Borrador feo', frogTitle: 'Informe' } },
    });
    render(<FrogWeeklyReview allowed />);
    expect(await screen.findByText('Revisión de la semana')).toBeInTheDocument();
    expect(screen.getByText(/2 de 3/)).toBeInTheDocument();
    expect(screen.getByText('Me da miedo hacerlo mal')).toBeInTheDocument();
    expect(screen.getByText('Borrador feo')).toBeInTheDocument();
  });

  it('fetches the review again when the refresh key changes', async () => {
    api.review.mockResolvedValueOnce({ isSunday: false, review: { ...review, named: 0 } });
    const { rerender } = render(<FrogWeeklyReview allowed refreshKey={0} />);
    expect(await screen.findByText('Esta semana aún no has nombrado ningún sapo.')).toBeInTheDocument();
    api.review.mockResolvedValueOnce({ isSunday: false, review });
    rerender(<FrogWeeklyReview allowed refreshKey={1} />);
    expect(await screen.findByText(/2 de 3/)).toBeInTheDocument();
    expect(api.review).toHaveBeenCalledTimes(2);
  });

  it('shows an empty week mid-week and logs errors', async () => {
    api.review.mockResolvedValueOnce({ isSunday: false, review: { ...review, named: 0 } });
    const { unmount } = render(<FrogWeeklyReview allowed />);
    expect(await screen.findByText('Esta semana aún no has nombrado ningún sapo.')).toBeInTheDocument();
    expect(screen.getByText('Tu semana hasta hoy')).toBeInTheDocument();
    unmount();
    api.review.mockRejectedValueOnce(new Error('x'));
    render(<FrogWeeklyReview allowed />);
    await waitFor(() => expect(logger.warn).toHaveBeenCalled());
  });
});

describe('FrogHistory', () => {
  const past = { id: 'h1', date: '2026-10-18', title: 'Ordenar papeles', firstStep: 's', barrier: null, status: 'done', firstStepDoneAt: null, doneAt: null, feeling: 'Alivio', steps: [] };

  it('is locked on Base', () => {
    render(<FrogHistory allowed={false} />);
    expect(screen.getByText('El historial de sapos está en Plus.')).toBeInTheDocument();
    expect(api.history).not.toHaveBeenCalled();
  });

  it('lists past frogs and paginates', async () => {
    api.history
      .mockResolvedValueOnce({ frogs: [past], nextBefore: '2026-10-18' })
      .mockResolvedValueOnce({ frogs: [{ ...past, id: 'h2', title: 'Llamar', feeling: null }], nextBefore: null });
    render(<FrogHistory allowed />);
    expect(await screen.findByText('Ordenar papeles')).toBeInTheDocument();
    expect(screen.getByText('Alivio')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ver más' }));
    expect(api.history).toHaveBeenLastCalledWith('2026-10-18');
    expect(await screen.findByText('Llamar')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver más' })).not.toBeInTheDocument();
  });

  it('shows the empty state and survives errors', async () => {
    api.history.mockResolvedValueOnce({ frogs: [], nextBefore: null });
    const { unmount } = render(<FrogHistory allowed />);
    expect(await screen.findByText('Aquí aparecerán tus sapos de otros días.')).toBeInTheDocument();
    unmount();
    api.history.mockRejectedValueOnce(new Error('x'));
    render(<FrogHistory allowed />);
    await waitFor(() => expect(logger.warn).toHaveBeenCalled());
  });
});
