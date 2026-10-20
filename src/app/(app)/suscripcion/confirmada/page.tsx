import type { Metadata } from 'next';
import CheckoutConfirmation from '@/components/billing/CheckoutConfirmation';

export const metadata: Metadata = {
  title: 'Suscripción confirmada',
  robots: { index: false, follow: false },
};

interface ConfirmationPageProps {
  readonly searchParams: Promise<Readonly<Record<string, string | string[] | undefined>>>;
}

export default async function SubscriptionConfirmedPage({ searchParams }: ConfirmationPageProps) {
  const { session_id: sessionId } = await searchParams;
  return <CheckoutConfirmation sessionId={typeof sessionId === 'string' ? sessionId : null} />;
}
