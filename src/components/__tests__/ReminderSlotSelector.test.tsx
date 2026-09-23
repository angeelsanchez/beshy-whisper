import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mockUseTheme = vi.fn().mockReturnValue({ isDay: true });
const mockUseReminderSlot = vi.fn();

vi.mock('@/context/ThemeContext', () => ({ useTheme: () => mockUseTheme() }));
vi.mock('@/hooks/useReminderSlot', () => ({ useReminderSlot: () => mockUseReminderSlot() }));

import ReminderSlotSelector from '../ReminderSlotSelector';

function setup(overrides: Record<string, unknown> = {}) {
  const changeSlot = vi.fn().mockResolvedValue(undefined);
  mockUseReminderSlot.mockReturnValue({
    slot: 'night', loading: false, saving: false, error: null, changeSlot, ...overrides,
  });
  return changeSlot;
}

describe('ReminderSlotSelector', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseTheme.mockReturnValue({ isDay: true });
  });

  it('renders three slots with the current one checked', () => {
    setup();
    render(<ReminderSlotSelector />);
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('radio', { name: /Noche/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: /Mañana/ })).toHaveAttribute('aria-checked', 'false');
  });

  it('changes slot when another option is clicked', async () => {
    const changeSlot = setup();
    render(<ReminderSlotSelector />);
    await userEvent.click(screen.getByRole('radio', { name: /Mañana/ }));
    expect(changeSlot).toHaveBeenCalledWith('morning');
  });

  it('does nothing when clicking the already selected slot', async () => {
    const changeSlot = setup();
    render(<ReminderSlotSelector />);
    await userEvent.click(screen.getByRole('radio', { name: /Noche/ }));
    expect(changeSlot).not.toHaveBeenCalled();
  });

  it('disables options while saving and shows errors', () => {
    setup({ saving: true, error: 'No se pudo guardar tu franja' });
    render(<ReminderSlotSelector />);
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled();
    expect(screen.getByText('No se pudo guardar tu franja')).toBeInTheDocument();
  });

  it('renders in night theme', () => {
    mockUseTheme.mockReturnValue({ isDay: false });
    setup({ slot: 'afternoon' });
    render(<ReminderSlotSelector />);
    expect(screen.getByRole('radio', { name: /Tarde/ })).toHaveAttribute('aria-checked', 'true');
  });
});
