import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { COOKIE_CONSENT_STORAGE_KEY } from '@/lib/cookie-consent';
import CookieConsentBanner from '../CookieConsentBanner';

describe('CookieConsentBanner', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('shows the banner when no consent decision is stored', async () => {
    render(<CookieConsentBanner />);
    expect(await screen.findByRole('dialog', { name: /preferencias de cookies/i })).toBeInTheDocument();
  });

  it('does not show the banner when consent was already accepted', () => {
    window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, 'accepted');
    render(<CookieConsentBanner />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not show the banner when consent was already rejected', () => {
    window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, 'rejected');
    render(<CookieConsentBanner />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('persists acceptance and hides the banner', async () => {
    const user = userEvent.setup();
    render(<CookieConsentBanner />);

    const acceptButton = await screen.findByRole('button', { name: /aceptar/i });
    await user.click(acceptButton);

    expect(window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY)).toBe('accepted');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('persists rejection and hides the banner', async () => {
    const user = userEvent.setup();
    render(<CookieConsentBanner />);

    const rejectButton = await screen.findByRole('button', { name: /rechazar/i });
    await user.click(rejectButton);

    expect(window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY)).toBe('rejected');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('links to the cookies policy page', async () => {
    render(<CookieConsentBanner />);
    const link = await screen.findByRole('link', { name: /más información/i });
    expect(link).toHaveAttribute('href', '/legal/cookies');
  });
});
