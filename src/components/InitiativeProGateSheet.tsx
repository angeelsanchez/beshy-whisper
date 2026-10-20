'use client';

import Link from 'next/link';
import InitiativeSheet from '@/components/InitiativeSheet';
import { useIsTwa } from '@/hooks/useIsTwa';
import { TWA_UPGRADE_MESSAGE, getPricingHref } from '@/lib/upgrade';
import { PRO_MAX_ACTIVE_INITIATIVES, PRO_MAX_PARTICIPANTS } from '@/app/api/initiatives/initiative-limits';

interface InitiativeProGateSheetProps {
  readonly onClose: () => void;
}

export default function InitiativeProGateSheet({
  onClose,
}: InitiativeProGateSheetProps): React.ReactElement {
  const pricingHref = getPricingHref(useIsTwa());

  if (pricingHref === null) {
    return (
      <InitiativeSheet title="Crear iniciativas" titleId="initiative-pro-gate-title" onClose={onClose}>
        <div className="space-y-4">
          <p className="text-sm text-ink">{TWA_UPGRADE_MESSAGE}</p>
          <p className="text-sm text-ink/70">
            Con tu plan actual puedes unirte a todas las iniciativas que ya existen.
          </p>
        </div>
      </InitiativeSheet>
    );
  }

  return (
    <InitiativeSheet title="Crear iniciativas es Pro" titleId="initiative-pro-gate-title" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-ink">
          Con el plan Pro puedes crear tus propias iniciativas e invitar a otras personas a seguirlas contigo:
          hasta {PRO_MAX_ACTIVE_INITIATIVES} activas a la vez, con un máximo de {PRO_MAX_PARTICIPANTS} participantes cada una.
        </p>
        <p className="text-sm text-ink/70">
          Con tu plan actual puedes unirte a todas las iniciativas que ya existen.
        </p>
        <Link
          href={pricingHref}
          className="block w-full rounded-full bg-ink py-3 text-center text-sm font-semibold text-canvas transition-opacity active:opacity-60"
        >
          Ver planes
        </Link>
      </div>
    </InitiativeSheet>
  );
}
