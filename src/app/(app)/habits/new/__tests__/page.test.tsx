import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { HabitWizardData, HabitWizardProps } from '@/components/habit-wizard/types';
import { habitDraftKey, saveHabitDraft } from '@/lib/habit-draft';

const USER = 'user-1';

const state = vi.hoisted(() => ({
  session: { user: { id: 'user-1' } } as { user: { id: string } } | null,
  isLoading: false,
  limit: { status: null as { active: number; max: number | null } | null, loading: false },
  createResult: null as unknown,
  replace: vi.fn(),
  wizardProps: [] as HabitWizardProps[],
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: state.replace, push: vi.fn(), back: vi.fn() }) }));
vi.mock('@/hooks/useAuthSession', () => ({ useAuthSession: () => ({ session: state.session, isLoading: state.isLoading }) }));
vi.mock('@/hooks/useHabitLimit', () => ({ useHabitLimit: () => ({ ...state.limit, refresh: vi.fn() }) }));
vi.mock('@/hooks/useHabits', () => ({
  useHabits: () => {
    // Mirrors useHabits: a 403 upgradeRequired sets the message and resolves to 'upgrade'.
    const [upgradeMessage, setUpgradeMessage] = useState<string | null>(null);
    return {
      upgradeMessage,
      clearUpgradeMessage: () => setUpgradeMessage(null),
      createHabit: async () => {
        if (state.createResult === 'upgrade') setUpgradeMessage('Tu plan permite hasta 3 hábitos activos.');
        return state.createResult;
      },
    };
  },
}));
vi.mock('@/components/HabitWizard', () => ({
  default: (props: HabitWizardProps) => {
    state.wizardProps.push(props);
    return (
      <div data-testid="wizard">
        <p>{props.initialData ? `Borrador: ${props.initialData.name}` : 'Asistente vacío'}</p>
        <button type="button" onClick={() => void props.onSubmit(WALK)}>Crear hábito</button>
        {props.additionalContent}
      </div>
    );
  },
}));

import NewHabitPage from '../page';

const WALK: HabitWizardData = {
  name: 'Caminar',
  description: '',
  trackingType: 'binary',
  frequencyMode: 'specific_days',
  targetDays: [1, 2, 3, 4, 5],
  color: '#4A2E1B',
  ifThenCue: 'Después de comer',
  ifThenAction: 'Saldré a caminar',
};

describe('NewHabitPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    sessionStorage.clear();
    state.session = { user: { id: USER } };
    state.isLoading = false;
    state.limit = { status: { active: 1, max: 3 }, loading: false };
    state.createResult = { id: 'h-new' };
    state.wizardProps = [];
  });

  it('opens the wizard while there is room', async () => {
    render(<NewHabitPage />);
    expect(await screen.findByText('Asistente vacío')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the full quota before the wizard and goes back to Hoy on close', async () => {
    state.limit = { status: { active: 3, max: 3 }, loading: false };
    render(<NewHabitPage />);

    expect(await screen.findByRole('dialog', { name: 'Has llegado a 3 hábitos activos' })).toBeInTheDocument();
    expect(screen.queryByTestId('wizard')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
    expect(state.replace).toHaveBeenCalledWith('/habits');
  });

  it('waits for the quota check before choosing', () => {
    state.limit = { status: null, loading: true };
    render(<NewHabitPage />);
    expect(screen.getByText('Cargando...')).toBeInTheDocument();
    expect(screen.queryByTestId('wizard')).not.toBeInTheDocument();
  });

  it('keeps the work as a draft when the quota fills up at the end (race), with a clear sheet', async () => {
    state.createResult = 'upgrade';
    const user = userEvent.setup();
    render(<NewHabitPage />);
    await user.click(await screen.findByRole('button', { name: 'Crear hábito' }));

    const dialog = await screen.findByRole('dialog', { name: 'Has llegado a 3 hábitos activos' });
    expect(dialog).toHaveTextContent('Hemos guardado este hábito como borrador');
    expect(JSON.parse(window.localStorage.getItem(habitDraftKey(USER)) ?? '{}').data).toEqual(WALK);

    await user.click(screen.getByRole('button', { name: 'Guardar como borrador' }));
    expect(state.replace).toHaveBeenCalledWith('/habits');
  });

  it('restores the draft when the wizard is opened again and clears it once created', async () => {
    saveHabitDraft(USER, WALK);
    const user = userEvent.setup();
    render(<NewHabitPage />);

    expect(await screen.findByText('Borrador: Caminar')).toBeInTheDocument();
    expect(state.wizardProps.at(-1)?.initialData?.target_days).toEqual([1, 2, 3, 4, 5]);
    expect(screen.getByText('Borrador recuperado')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Crear hábito' }));
    await waitFor(() => expect(window.localStorage.getItem(habitDraftKey(USER))).toBeNull());
  });

  it('can discard the restored draft and start from scratch', async () => {
    saveHabitDraft(USER, WALK);
    render(<NewHabitPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Descartar' }));

    expect(screen.getByText('Asistente vacío')).toBeInTheDocument();
    expect(window.localStorage.getItem(habitDraftKey(USER))).toBeNull();
  });

  it('reports a plain failure to the wizard without touching the draft', async () => {
    state.createResult = null;
    render(<NewHabitPage />);
    await screen.findByTestId('wizard');
    let result: boolean | 'handled' | undefined;
    await act(async () => {
      result = await state.wizardProps.at(-1)?.onSubmit(WALK);
    });
    expect(result).toBe(false);
    expect(window.localStorage.getItem(habitDraftKey(USER))).toBeNull();
  });

  it('redirects to login without session and shows loading while the session loads', () => {
    state.isLoading = true;
    const { unmount } = render(<NewHabitPage />);
    expect(screen.getByText('Cargando...')).toBeInTheDocument();
    unmount();

    state.isLoading = false;
    state.session = null;
    render(<NewHabitPage />);
    expect(state.replace).toHaveBeenCalledWith('/login');
  });
});
