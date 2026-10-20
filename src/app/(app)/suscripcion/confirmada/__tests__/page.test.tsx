import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@/components/billing/CheckoutConfirmation', () => ({
  default: ({ sessionId }: { sessionId: string | null }) => <p>session {String(sessionId)}</p>,
}));

import SubscriptionConfirmedPage, { metadata } from '@/app/(app)/suscripcion/confirmada/page';

async function renderPage(params: Record<string, string | string[] | undefined>): Promise<void> {
  render(await SubscriptionConfirmedPage({ searchParams: Promise.resolve(params) }));
}

describe('/suscripcion/confirmada page', () => {
  it('passes the Stripe session id to the confirmation', async () => {
    await renderPage({ session_id: 'cs_test_1' });
    expect(screen.getByText('session cs_test_1')).toBeInTheDocument();
  });

  it('passes null for a missing or repeated session id', async () => {
    await renderPage({ session_id: ['a', 'b'] });
    expect(screen.getByText('session null')).toBeInTheDocument();
  });

  it('is not indexed', () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
