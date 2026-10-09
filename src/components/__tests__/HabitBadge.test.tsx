import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import HabitBadge from '../HabitBadge';

describe('HabitBadge', () => {
  it('renders plain text for the building badge', () => {
    render(<HabitBadge type="building" />);
    expect(screen.getByText('21 días')).toBeDefined();
  });

  it('renders plain text for the identity badge', () => {
    const { container } = render(<HabitBadge type="identity" />);
    expect(screen.getByText('90 días')).toBeDefined();
    expect(container.querySelector('svg')).toBeNull();
  });
});
