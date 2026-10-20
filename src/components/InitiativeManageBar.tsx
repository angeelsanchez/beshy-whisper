'use client';

import { useState } from 'react';
import { Flag, Pencil } from 'lucide-react';

interface InitiativeManageBarProps {
  readonly ending: boolean;
  readonly onEdit: () => void;
  readonly onEnd: () => void;
}

const SECONDARY_BUTTON =
  'inline-flex items-center gap-1.5 rounded-full border border-ink px-4 py-2 text-sm font-medium text-ink transition-opacity active:opacity-60';

export default function InitiativeManageBar({
  ending,
  onEdit,
  onEnd,
}: InitiativeManageBarProps): React.ReactElement {
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <div className="space-y-3 border-t border-ink/10 pt-4">
        <p className="text-sm text-ink">
          ¿Terminar esta iniciativa? Dejará de estar disponible para todos los participantes.
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={() => setConfirming(false)} disabled={ending} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={onEnd}
            disabled={ending}
            className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-canvas transition-opacity active:opacity-60 disabled:opacity-50"
          >
            {ending ? 'Terminando...' : 'Sí, terminar'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-2 border-t border-ink/10 pt-4">
      <button type="button" onClick={onEdit} className={SECONDARY_BUTTON}>
        <Pencil className="h-4 w-4" strokeWidth={1.5} />
        Editar
      </button>
      <button type="button" onClick={() => setConfirming(true)} className={SECONDARY_BUTTON}>
        <Flag className="h-4 w-4" strokeWidth={1.5} />
        Terminar
      </button>
    </div>
  );
}
