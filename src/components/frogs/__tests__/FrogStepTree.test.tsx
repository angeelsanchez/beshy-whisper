import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const api = vi.hoisted(() => ({ addSteps: vi.fn(), updateStep: vi.fn(), removeStep: vi.fn(), templates: vi.fn() }));
const logger = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }));

vi.mock('@/components/frogs/frog-api', async () => {
  const actual = await vi.importActual<typeof import('@/components/frogs/frog-api')>('@/components/frogs/frog-api');
  return { ...actual, frogApi: api };
});
vi.mock('@/lib/logger', () => ({ logger }));

import FrogStepTree from '../FrogStepTree';
import { FROG_TEMPLATES } from '@/data/frog-templates';
import type { Frog, FrogStep } from '@/lib/frogs';

const leaf = (id: string, depth: number, children: FrogStep[] = [], done = false): FrogStep => ({
  id, parentId: null, depth, text: `Paso ${id}`, done, children,
});
const frog: Frog = {
  id: 'f1', date: '2026-10-20', title: 'T', firstStep: 'S', barrier: null, status: 'pending',
  firstStepDoneAt: null, doneAt: null, feeling: null,
  steps: [leaf('a', 1, [leaf('b', 2, [leaf('c', 3)], true)])],
};

function setup(props: Partial<{ frog: Frog; canBranch: boolean; canUseTemplates: boolean }> = {}) {
  const onChange = vi.fn();
  render(<FrogStepTree frog={props.frog ?? frog} canBranch={props.canBranch ?? true} canUseTemplates={props.canUseTemplates ?? true} onChange={onChange} />);
  return onChange;
}

beforeEach(() => {
  vi.clearAllMocks();
  api.addSteps.mockResolvedValue(frog);
  api.updateStep.mockResolvedValue(frog);
  api.removeStep.mockResolvedValue(frog);
});

describe('FrogStepTree', () => {
  it('shows only the locked note on Base without steps', () => {
    setup({ frog: { ...frog, steps: [] }, canBranch: false });
    expect(screen.getByText('Trocear el sapo en pasos está en Plus.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('keeps existing steps usable after a downgrade, without adding', async () => {
    setup({ canBranch: false });
    expect(screen.queryByRole('button', { name: 'Dividir Paso a' })).not.toBeInTheDocument();
    expect(screen.getByText('Trocear el sapo en pasos está en Plus.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Marcar Paso a' }));
    expect(api.updateStep).toHaveBeenCalledWith('f1', 'a', { done: true });
  });

  it('renders the nested tree and limits splitting to depth 3', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Dividir Paso a' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dividir Paso b' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Dividir Paso c' })).not.toBeInTheDocument();
  });

  it('adds root steps and sub-steps', async () => {
    const onChange = setup();
    await userEvent.type(screen.getByLabelText('Siguiente paso'), 'Nuevo paso{Enter}');
    expect(api.addSteps).toHaveBeenCalledWith('f1', null, ['Nuevo paso']);
    expect(onChange).toHaveBeenCalledWith(frog);

    await userEvent.click(screen.getByRole('button', { name: 'Dividir Paso a' }));
    await userEvent.type(screen.getByLabelText('Paso más pequeño'), 'Sub');
    await userEvent.click(screen.getAllByRole('button', { name: 'Añadir paso' })[0]);
    expect(api.addSteps).toHaveBeenLastCalledWith('f1', 'a', ['Sub']);
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByLabelText('Paso más pequeño')).not.toBeInTheDocument();
  });

  it('ignores empty steps', async () => {
    setup();
    await userEvent.type(screen.getByLabelText('Siguiente paso'), '   {Enter}');
    expect(api.addSteps).not.toHaveBeenCalled();
  });

  it('toggles and removes steps, showing errors', async () => {
    api.removeStep.mockRejectedValue(new Error('x'));
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Desmarcar Paso b' }));
    expect(api.updateStep).toHaveBeenCalledWith('f1', 'b', { done: false });
    await userEvent.click(screen.getByRole('button', { name: 'Quitar Paso c' }));
    expect(api.removeStep).toHaveBeenCalledWith('f1', 'c');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('suggests steps for the chosen barrier and adds them', async () => {
    api.templates.mockResolvedValue(FROG_TEMPLATES.enorme);
    setup({ frog: { ...frog, barrier: 'enorme' } });
    const suggestion = await screen.findByRole('button', { name: FROG_TEMPLATES.enorme.steps[0] });
    expect(screen.getByText(FROG_TEMPLATES.enorme.hint)).toBeInTheDocument();
    await userEvent.click(suggestion);
    expect(api.addSteps).toHaveBeenCalledWith('f1', null, [FROG_TEMPLATES.enorme.steps[0]]);
  });

  it('renders nothing when templates are missing or fail', async () => {
    api.templates.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('x'));
    const { unmount } = render(<FrogStepTree frog={{ ...frog, barrier: 'miedo' }} canBranch canUseTemplates onChange={vi.fn()} />);
    await waitFor(() => expect(api.templates).toHaveBeenCalledTimes(1));
    unmount();
    setup({ frog: { ...frog, barrier: 'miedo' } });
    await waitFor(() => expect(logger.warn).toHaveBeenCalled());
  });

  it('locks templates for plans without them', () => {
    setup({ frog: { ...frog, barrier: 'miedo' }, canUseTemplates: false });
    expect(screen.getByText('Las sugerencias por bloqueo están en Plus.')).toBeInTheDocument();
    expect(api.templates).not.toHaveBeenCalled();
  });
});
