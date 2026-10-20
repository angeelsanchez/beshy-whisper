'use client';

import { useIsTwa } from '@/hooks/useIsTwa';

interface HideInTwaProps {
  readonly children: React.ReactNode;
}

/** Oculta enlaces de compra dentro de la TWA; desde componentes de servidor que no pueden usar el hook. */
export default function HideInTwa({ children }: HideInTwaProps): React.ReactElement | null {
  return useIsTwa() ? null : <>{children}</>;
}
