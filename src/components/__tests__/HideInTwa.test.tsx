import { describe, it, expect, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import HideInTwa from '@/components/HideInTwa';
import { TWA_STORAGE_KEY } from '@/lib/twa';

afterEach(() => sessionStorage.clear());

describe('HideInTwa', () => {
  it('renders its children on the web', () => {
    render(<HideInTwa><p>Ver planes</p></HideInTwa>);
    expect(screen.getByText('Ver planes')).toBeInTheDocument();
  });

  it('renders nothing inside the TWA', () => {
    sessionStorage.setItem(TWA_STORAGE_KEY, '1');
    const { container } = render(<HideInTwa><p>Ver planes</p></HideInTwa>);
    expect(container).toBeEmptyDOMElement();
  });
});
