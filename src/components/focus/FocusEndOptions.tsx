'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import { useWakeLock } from '@/components/focus/useWakeLock';
import { readEndSoundEnabled, writeEndSoundEnabled } from '@/components/focus/focus-cues';

interface FocusEndOptionsProps {
  /** En marcha (no en pausa): solo entonces se mantiene la pantalla encendida. */
  readonly running: boolean;
  /** Con duración: solo entonces hay un final que pueda sonar. */
  readonly timed: boolean;
}

interface OptionToggleProps {
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}

function OptionToggle({ label, checked, onChange }: OptionToggleProps): React.ReactElement {
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border peer-focus-visible:ring-2 peer-focus-visible:ring-ink/60 ${
          checked ? 'border-ink bg-ink text-canvas' : 'border-ink/60'
        }`}
      >
        {checked && <Check className="h-3 w-3" strokeWidth={1.5} />}
      </span>
      <span className="text-meta text-ink/70">{label}</span>
    </label>
  );
}

/** Opciones discretas de la sesión en marcha: pantalla encendida y sonido al terminar. */
export default function FocusEndOptions({ running, timed }: FocusEndOptionsProps): React.ReactElement | null {
  const wakeLock = useWakeLock(running);
  const [sound, setSound] = useState(readEndSoundEnabled);

  if (!wakeLock.supported && !timed) return null;

  function changeSound(value: boolean): void {
    writeEndSoundEnabled(value);
    setSound(value);
  }

  return (
    <div className="flex flex-col items-center gap-2 border-t border-ink/10 pt-4 sm:flex-row sm:justify-center sm:gap-6">
      {wakeLock.supported && (
        <OptionToggle label="Mantener la pantalla encendida" checked={wakeLock.enabled} onChange={wakeLock.setEnabled} />
      )}
      {timed && <OptionToggle label="Sonido al terminar" checked={sound} onChange={changeSound} />}
    </div>
  );
}
