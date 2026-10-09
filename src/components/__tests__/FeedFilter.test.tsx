import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FeedFilter from '../FeedFilter';

describe('FeedFilter', () => {
  it('renders nothing for unauthenticated users', () => {
    const { container } = render(
      <FeedFilter filter="all" onFilterChange={vi.fn()} isAuthenticated={false} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('marks the active option as pressed', () => {
    render(<FeedFilter filter="following" onFilterChange={vi.fn()} isAuthenticated />);
    expect(screen.getByRole('button', { name: 'Siguiendo' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('notifies the selected filter', async () => {
    const onFilterChange = vi.fn();
    render(<FeedFilter filter="all" onFilterChange={onFilterChange} isAuthenticated />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Siguiendo' }));
    expect(onFilterChange).toHaveBeenCalledWith('following');
  });
});
