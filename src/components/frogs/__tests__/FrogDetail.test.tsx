import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const api = vi.hoisted(() => ({ update: vi.fn(), remove: vi.fn(), saveAsPrivateWhisper: vi.fn(), templates: vi.fn() }));

vi.mock('@/components/frogs/frog-api', async () => {
  const actual = await vi.importActual<typeof import('@/components/frogs/frog-api')>('@/components/frogs/frog-api');
  return { ...actual, frogApi: api };
});
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import FrogDetail from '../FrogDetail';
import { FrogApiError } from '@/components/frogs/frog-api';
import type { Frog, FrogFeatures } from '@/lib/frogs';

const none: FrogFeatures = { branching: false, templates: false, reminder: false, history: false, share: false, review: false };
const frog: Frog = {
  id: 'f1', date: '2026-10-20', title: 'Escribir el informe', firstStep: 'Abre el documento', barrier: null,
  status: 'pending', firstStepDoneAt: null, doneAt: null, feeling: null, steps: [],
};

function setup(overrides: Partial<Frog> = {}, features: FrogFeatures = none) {
  const onChange = vi.fn();
  const onDeleted = vi.fn();
  render(<FrogDetail frog={{ ...frog, ...overrides }} features={features} onChange={onChange} onDeleted={onDeleted} />);
  return { onChange, onDeleted };
}

afterEach(() => sessionStorage.clear());

beforeEach(() => {
  vi.clearAllMocks();
  api.update.mockImplementation(async (_id: string, payload: Record<string, unknown>) => ({ ...frog, ...payload }));
});

describe('FrogDetail', () => {
  it('marks the first step and eats the frog', async () => {
    const { onChange } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Marcar primer paso como hecho' }));
    expect(api.update).toHaveBeenCalledWith('f1', { action: 'first_step_done' });
    await userEvent.click(screen.getByRole('button', { name: 'Me lo he comido' }));
    expect(api.update).toHaveBeenLastCalledWith('f1', { action: 'done' });
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('undoes the first step', async () => {
    setup({ status: 'first_step' });
    await userEvent.click(screen.getByRole('button', { name: 'Desmarcar primer paso' }));
    expect(api.update).toHaveBeenCalledWith('f1', { action: 'undo_first_step' });
  });

  it('sets and clears the barrier', async () => {
    setup({ barrier: 'miedo' });
    await userEvent.click(screen.getByRole('button', { name: 'Me da miedo hacerlo mal' }));
    expect(api.update).toHaveBeenCalledWith('f1', { barrier: null });
    await userEvent.click(screen.getByRole('button', { name: 'Es aburrido' }));
    expect(api.update).toHaveBeenLastCalledWith('f1', { barrier: 'aburrido' });
  });

  it('shows a locked note for branching on Base', () => {
    setup();
    expect(screen.getByText('Trocear el sapo en pasos está en Plus.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver planes' })).toHaveAttribute('href', '/precios');
  });

  it('keeps the locked note but drops the pricing link inside the TWA', () => {
    sessionStorage.setItem('bsy_twa', '1');
    setup();
    expect(screen.getByText('Trocear el sapo en pasos está en Plus.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ver planes' })).not.toBeInTheDocument();
  });

  it('shows errors from updates', async () => {
    api.update.mockRejectedValue(new FrogApiError('No aplica', 409, false));
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Me lo he comido' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No aplica');
  });

  it('confirms before deleting', async () => {
    api.remove.mockResolvedValue({});
    const { onDeleted } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Quitar sapo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Quitar sapo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Quitar' }));
    expect(api.remove).toHaveBeenCalledWith('f1');
    expect(onDeleted).toHaveBeenCalled();
  });

  it('shows delete errors', async () => {
    api.remove.mockRejectedValue(new Error('x'));
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Quitar sapo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Quitar' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  describe('when eaten', () => {
    it('reopens', async () => {
      setup({ status: 'done' });
      await userEvent.click(screen.getByRole('button', { name: 'Reabrir sapo' }));
      expect(api.update).toHaveBeenCalledWith('f1', { action: 'reopen' });
    });

    it('saves the feeling alone', async () => {
      setup({ status: 'done' });
      expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
      await userEvent.type(screen.getByLabelText(/Cómo me sentí/), 'Ligero');
      await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
      expect(api.update).toHaveBeenCalledWith('f1', { feeling: 'Ligero' });
      expect(await screen.findByRole('status')).toHaveTextContent('Guardado.');
      expect(api.saveAsPrivateWhisper).not.toHaveBeenCalled();
    });

    it('also saves a private whisper when asked', async () => {
      api.saveAsPrivateWhisper.mockResolvedValue({});
      setup({ status: 'done', feeling: 'Bien' });
      await userEvent.click(screen.getByRole('checkbox', { name: 'Guardarlo también como whisper privado' }));
      await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
      expect(api.saveAsPrivateWhisper).toHaveBeenCalledWith('Hoy me comí el sapo: Escribir el informe. Bien', expect.stringMatching(/^(DIA|NOCHE)$/));
      expect(await screen.findByRole('status')).toHaveTextContent('también como whisper privado');
    });

    it('explains when the whisper slot is taken or fails', async () => {
      api.saveAsPrivateWhisper.mockRejectedValueOnce(new FrogApiError('dup', 409, false)).mockRejectedValueOnce(new Error('x'));
      setup({ status: 'done', feeling: 'Bien' });
      const checkbox = screen.getByRole('checkbox', { name: 'Guardarlo también como whisper privado' });
      await userEvent.click(checkbox);
      await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
      expect(await screen.findByText(/Ya tienes el whisper de esta franja/)).toBeInTheDocument();
      await userEvent.click(checkbox);
      await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
      expect(await screen.findByText('Guardado. El whisper no se pudo crear.')).toBeInTheDocument();
    });

    it('shows feeling save errors', async () => {
      api.update.mockRejectedValue(new FrogApiError('Solo al terminar', 409, false));
      setup({ status: 'done', feeling: 'Bien' });
      await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
      expect(await screen.findByRole('status')).toHaveTextContent('Solo al terminar');
    });
  });
});
