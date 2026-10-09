import { CATEGORIES } from '@/lib/habit-templates';
import AppIcon from '@/components/AppIcon';
import FormError from './FormError';
import { formatDaysLabel } from './utils';
import type { FormState, FieldUpdater } from './types';

function PreviewCard({
  form,
}: {
  readonly form: FormState;
}): React.ReactElement {
  return (
    <div className="rounded-lg border border-ink/10 p-4">
      <div className="flex items-center gap-3">
        {form.icon && <AppIcon identifier={form.icon} type="habit" className="w-6 h-6 flex-shrink-0" />}
        <div className="flex-1 min-w-0">
          <div className="font-medium truncate text-ink">
            {form.name}
          </div>
          {form.description && (
            <div className="text-meta mt-0.5 truncate text-ink/60">
              {form.description}
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 pt-3 border-t text-meta space-y-1.5 border-ink/10 text-ink/60">
        <div className="flex justify-between">
          <span>Tipo</span>
          <span className="font-medium">
            {form.trackingType === 'binary'
              ? 'Sí/No'
              : form.trackingType === 'timer'
                ? `${form.targetValueStr} min/día`
                : `${form.targetValueStr} ${form.unit}/día`}
          </span>
        </div>
        <div className="flex justify-between">
          <span>Frecuencia</span>
          <span className="font-medium">
            {form.frequencyMode === 'weekly_count'
              ? `${form.weeklyTargetStr} días/semana`
              : formatDaysLabel(form.targetDays)}
          </span>
        </div>
        {form.category && (
          <div className="flex justify-between">
            <span>Categoría</span>
            <span className="font-medium flex items-center gap-1"><AppIcon identifier={CATEGORIES[form.category].icon} type="category" className="w-3.5 h-3.5" /> {CATEGORIES[form.category].label}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function ReminderToggle({
  enabled,
  time,
  onToggle,
  onTimeChange,
}: {
  readonly enabled: boolean;
  readonly time: string;
  readonly onToggle: () => void;
  readonly onTimeChange: (val: string) => void;
}): React.ReactElement {
  if (!enabled) {
    return (
      <div className="border-t border-ink/10 pt-4">
        <button
          type="button"
          onClick={onToggle}
          className="text-left w-full transition-opacity active:opacity-60"
        >
          <p className="text-sm font-medium text-ink">
            Activar recordatorio
          </p>
          <p className="text-meta text-ink/60">
            Recibe una notificación push diaria
          </p>
        </button>
      </div>
    );
  }

  return (
    <div className="border-t border-ink/10 pt-4 space-y-3">
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm font-medium text-ink">
          Recordatorio activo
        </p>
        <button
          type="button"
          onClick={onToggle}
          className="text-meta font-medium px-2 py-1 rounded-lg transition-opacity text-ink/70 active:opacity-60"
        >
          Desactivar
        </button>
      </div>
      <div className="rounded-lg border overflow-hidden border-ink/20 bg-field">
        <input
          type="time"
          value={time}
          onChange={e => onTimeChange(e.target.value)}
          aria-label="Hora del recordatorio"
          className="w-full px-3 py-2 text-sm border-none bg-transparent text-ink"
        />
      </div>
    </div>
  );
}

function ConfirmStep({
  form,
  mode,
  error,
  submitting,
  onChange,
  onSubmit,
}: {
  readonly form: FormState;
  readonly mode: 'create' | 'edit';
  readonly error: string | null;
  readonly submitting: boolean;
  readonly onChange: FieldUpdater;
  readonly onSubmit: () => void;
}): React.ReactElement {
  return (
    <div className="space-y-4">
      {error && <FormError message={error} />}

      <PreviewCard form={form} />

      <ReminderToggle
        enabled={form.reminderEnabled}
        time={form.reminderTime}
        onToggle={() => onChange('reminderEnabled', !form.reminderEnabled)}
        onTimeChange={val => onChange('reminderTime', val)}
      />

      <div className="border-t border-ink/10 pt-4">
        <label className="flex items-center gap-3 cursor-pointer text-ink">
          <input
            type="checkbox"
            checked={form.hasProgression}
            onChange={e => onChange('hasProgression', e.target.checked)}
            className="w-5 h-5 cursor-pointer accent-ink"
          />
          <span className="text-sm font-medium">Activar progresión de niveles</span>
        </label>
        <p className="text-meta mt-2 text-ink/60">
          Divide este hábito en 2-10 niveles progresivos para aumentar la dificultad con el tiempo
        </p>
      </div>

      <button
        type="button"
        onClick={onSubmit}
        disabled={submitting}
        className="w-full py-3 rounded-lg text-sm font-semibold transition-opacity bg-ink text-canvas active:opacity-60 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {submitting ? 'Guardando...' : mode === 'create' ? 'Crear hábito' : 'Guardar cambios'}
      </button>
    </div>
  );
}

export default ConfirmStep;
