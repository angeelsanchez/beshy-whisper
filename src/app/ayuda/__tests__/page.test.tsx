import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ cookieValue: undefined as string | undefined }));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (name === 'bsy_twa' && mocks.cookieValue !== undefined ? { name, value: mocks.cookieValue } : undefined),
  }),
}));
vi.mock('@/components/SupportForm', () => ({ default: () => <form aria-label="formulario de soporte" /> }));
vi.mock('@/components/HelpFaq', () => ({
  default: ({ initialTwa }: { initialTwa: boolean }) => <div>{initialTwa ? 'faq twa' : 'faq web'}</div>,
}));

import HelpPage, { metadata } from '../page';

beforeEach(() => {
  mocks.cookieValue = undefined;
});

describe('/ayuda page', () => {
  it('is an indexable public page with a canonical URL', () => {
    expect(metadata.title).toBe('Ayuda y contacto');
    expect(metadata.alternates?.canonical).toMatch(/\/ayuda$/);
    expect(metadata.robots).toBeUndefined();
  });

  it('renders the FAQ and the contact form', async () => {
    render(await HelpPage());
    expect(screen.getByRole('heading', { level: 1, name: 'Ayuda y contacto' })).toBeInTheDocument();
    expect(screen.getByText('faq web')).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'formulario de soporte' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Escríbenos' })).toBeInTheDocument();
  });

  it('passes the TWA cookie to the FAQ and has no /precios link', async () => {
    mocks.cookieValue = '1';
    render(await HelpPage());
    expect(screen.getByText('faq twa')).toBeInTheDocument();
    expect(screen.getAllByRole('link').map((l) => l.getAttribute('href'))).not.toContain('/precios');
  });
});
