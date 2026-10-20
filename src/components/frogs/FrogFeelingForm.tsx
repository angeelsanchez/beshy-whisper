'use client';

import { useId, useState } from 'react';
import { isDaytimeHour } from '@/lib/theme';
import { FROG_FEELING_MAX, buildFrogWhisperText, type Frog } from '@/lib/frogs';
import { FrogApiError, errorMessage, frogApi } from '@/components/frogs/frog-api';
import { INPUT_CLASS, PRIMARY_BUTTON_CLASS } from '@/components/frogs/frog-styles';

interface FrogFeelingFormProps {
  readonly frog: Frog;
  readonly onChange: (frog: Frog) => void;
}

const WHISPER_CONFLICT_STATUS = 409;

export default function FrogFeelingForm({ frog, onChange }: FrogFeelingFormProps): React.ReactElement {
  const inputId = useId();
  const [feeling, setFeeling] = useState(frog.feeling ?? '');
  const [asWhisper, setAsWhisper] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const saveWhisper = async (text: string): Promise<string> => {
    try {
      const franja = isDaytimeHour(new Date().getHours()) ? 'DIA' : 'NOCHE';
      await frogApi.saveAsPrivateWhisper(buildFrogWhisperText(frog.title, text), franja);
      return 'Guardado, también como whisper privado.';
    } catch (error) {
      if (error instanceof FrogApiError && error.status === WHISPER_CONFLICT_STATUS) {
        return 'Guardado. Ya tienes el whisper de esta franja, así que no se ha creado otro.';
      }
      return 'Guardado. El whisper no se pudo crear.';
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const text = feeling.trim();
    if (!text) return;
    setSaving(true);
    setMessage('');
    try {
      onChange(await frogApi.update(frog.id, { feeling: text }));
      setMessage(asWhisper ? await saveWhisper(text) : 'Guardado.');
      setAsWhisper(false);
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <label htmlFor={inputId} className="block text-sm font-medium">
        Cómo me sentí <span className="font-normal text-ink/60">(opcional)</span>
      </label>
      <input
        id={inputId}
        value={feeling}
        onChange={(e) => setFeeling(e.target.value)}
        maxLength={FROG_FEELING_MAX}
        placeholder="Una línea, solo para ti"
        className={`${INPUT_CLASS} font-reading`}
      />
      <label className="flex min-h-[44px] items-center gap-2 text-meta text-ink/70">
        <input type="checkbox" checked={asWhisper} onChange={(e) => setAsWhisper(e.target.checked)} className="h-4 w-4 accent-current" />
        Guardarlo también como whisper privado
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={saving || !feeling.trim()} className={PRIMARY_BUTTON_CLASS}>
          {saving ? 'Guardando…' : 'Guardar'}
        </button>
        {message && (
          <p role="status" className="text-meta">
            {message}
          </p>
        )}
      </div>
    </form>
  );
}
