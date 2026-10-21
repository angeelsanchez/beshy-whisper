import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('@/components/ReminderSlotSelector', () => ({
  default: () => <div data-testid="reminder-slot-selector" />,
}));

import OnboardingSheet from '../OnboardingSheet';

const onFinish = vi.fn();

function renderSheet() {
  return render(<OnboardingSheet onFinish={onFinish} />);
}

function goToPillars() {
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
}

describe('OnboardingSheet', () => {
  beforeEach(() => {
    onFinish.mockClear();
  });

  it('opens as an accessible modal dialog on step 1, rendered at the end of body', () => {
    const { container } = renderSheet();
    const dialog = screen.getByRole('dialog', { name: 'Qué es BESHY' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container).toBeEmptyDOMElement();
    expect(screen.getByText('Paso 1 de 3')).toBeInTheDocument();
    expect(screen.getByText(/Un diario tranquilo, sin dopamina/)).toBeInTheDocument();
    for (const label of ['Escribir', 'Foco', 'Pueblo']) expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('can be skipped on step 1 without a choice', () => {
    renderSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Saltar' }));
    expect(onFinish).toHaveBeenCalledWith({ choice: null, goToPillar: false });
  });

  it('skips with Escape', () => {
    renderSheet();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onFinish).toHaveBeenCalledWith({ choice: null, goToPillar: false });
  });

  it('shows the four pillars on step 2 and moves focus to the new title', () => {
    renderSheet();
    goToPillars();
    expect(screen.getByText('Paso 2 de 3')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '¿Por dónde quieres empezar?' })).toHaveFocus();
    for (const label of [
      'Escribir mi primer whisper',
      'Comerme mi sapo de hoy',
      'Una sesión de foco',
      'Crear un hábito',
    ]) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
  });

  it('can go back from step 2 and skip from step 2', () => {
    renderSheet();
    goToPillars();
    fireEvent.click(screen.getByRole('button', { name: 'Atrás' }));
    expect(screen.getByText('Paso 1 de 3')).toBeInTheDocument();
    goToPillars();
    fireEvent.click(screen.getByRole('button', { name: 'Saltar' }));
    expect(onFinish).toHaveBeenCalledWith({ choice: null, goToPillar: false });
  });

  it('picking a pillar leads to the calm step with the notification slot and privacy line', () => {
    renderSheet();
    goToPillars();
    fireEvent.click(screen.getByRole('button', { name: 'Una sesión de foco' }));
    expect(screen.getByText('Paso 3 de 3')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tranquilidad' })).toBeInTheDocument();
    expect(screen.getByTestId('reminder-slot-selector')).toBeInTheDocument();
    expect(screen.getByText(/Tus whispers privados solo los ves tú/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ajustar notificaciones en tu perfil' })).toHaveAttribute('href', '/profile');
  });

  it('finishes by going to the chosen pillar', () => {
    renderSheet();
    goToPillars();
    fireEvent.click(screen.getByRole('button', { name: 'Comerme mi sapo de hoy' }));
    fireEvent.click(screen.getByRole('button', { name: 'Comerme mi sapo de hoy' }));
    expect(onFinish).toHaveBeenCalledWith({ choice: 'frog', goToPillar: true });
  });

  it('keeps the choice but does not navigate when skipped on step 3', () => {
    renderSheet();
    goToPillars();
    fireEvent.click(screen.getByRole('button', { name: 'Crear un hábito' }));
    fireEvent.click(screen.getByRole('button', { name: 'Saltar' }));
    expect(onFinish).toHaveBeenCalledWith({ choice: 'habit', goToPillar: false });
  });

  it('closes without navigating to the pillar when opening the notification settings', () => {
    renderSheet();
    goToPillars();
    fireEvent.click(screen.getByRole('button', { name: 'Escribir mi primer whisper' }));
    const link = screen.getByRole('link', { name: 'Ajustar notificaciones en tu perfil' });
    link.addEventListener('click', (event) => event.preventDefault());
    fireEvent.click(link);
    expect(onFinish).toHaveBeenCalledWith({ choice: 'write', goToPillar: false });
  });

  it('remembers the selection when going back from step 3', () => {
    renderSheet();
    goToPillars();
    fireEvent.click(screen.getByRole('button', { name: 'Una sesión de foco' }));
    fireEvent.click(screen.getByRole('button', { name: 'Atrás' }));
    expect(screen.getByRole('button', { name: 'Una sesión de foco' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Crear un hábito' })).toHaveAttribute('aria-pressed', 'false');
  });
});
