import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { BASE_URL } from '@/lib/constants';

export const metadata: Metadata = {
  title: 'Modo Invitado',
  description:
    'Prueba BESHY Whisper sin registrarte. Escribe tu primer susurro como invitado y descubre el journaling diario.',
  alternates: {
    canonical: `${BASE_URL}/guest`,
  },
};

export default function GuestLayout({ children }: Readonly<{ children: ReactNode }>) {
  return children;
}
