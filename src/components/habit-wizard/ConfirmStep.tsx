import { CATEGORIES } from '@/lib/habit-templates';
import AppIcon from '@/components/AppIcon';
import { Bell, BellOff } from 'lucide-react';
import { formatDaysLabel } from './utils';
import type { FormState, FieldUpdater } from './types';
import { useTheme } from '@/context/ThemeContext';

function PreviewCard({
  form,
}: {
  readonly form: FormState;
}): React.ReactElement {
  return (
    <div className="rounded-xl p-4 bg-ink/5">
      <div className="flex items-center gap-3">
        {form.icon && <AppIcon identifier={form.icon} type="habit" className="w-6 h-6 flex-shrink-0" />}
        <div className="flex-1 min-w-0">
          <div className="font-medium truncate text-ink">
            {form.name}
          </div>
          {form.description && (
            <div className="text-xs mt-0.5 truncate text-ink/60">
              {form.description}
            </div>
          )}
        </div>
        <div className="w-6 h-6 rounded-lg flex-shrink-0" style={{ backgroundColor: form.color }} />
      </div>

      <div className="mt-3 pt-3 border-t text-xs space-y-1.5 border-ink/10 text-ink/60">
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
  const { isDay } = useTheme();
  if (!enabled) {
    return (
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center gap-3 p-3 rounded-xl border border-dashed transition-colors border-ink/20 hover:border-ink/40 hover:bg-ink/5"
      >
        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-ink/10">
          <BellOff className="w-4 h-4 text-ink/40" strokeWidth={2} />
        </div>
        <div className="text-left flex-1">
          <p className="text-sm font-medium text-ink/60">
            Activar recordatorio
          </p>
          <p className="text-xs text-ink/35">
            Recibe una notificación push diaria
          </p>
        </div>
      </button>
    );
  }

  return (
    <div className="rounded-xl border p-3 space-y-3 border-ink/20 bg-ink/5">
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-ink/15">
          <Bell className="w-4 h-4 text-ink" strokeWidth={2} />
        </div>
        <div className="flex-1">
          <p className="text-sm font-medium text-ink">
            Recordatorio activo
          </p>
        </div>
        <button
          type="button"
          onClick={onToggle}
          className="text-xs font-medium px-2 py-1 rounded-md transition-colors text-ink/50 hover:text-ink hover:bg-ink/10"
        >
          Desactivar
        </button>
      </div>
      <div className={`rounded-lg border overflow-hidden border-ink/15 ${isDay ? 'bg-white/60' : 'bg-white/5'}`}>
        <input
          type="time"
          value={time}
          onChange={e => onTimeChange(e.target.value)}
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
      {error && (
        <div className="p-3 rounded-lg bg-red-500/10">
          <p className="text-sm text-red-500 font-medium">{error}</p>
        </div>
      )}

      <PreviewCard form={form} />

      <ReminderToggle
        enabled={form.reminderEnabled}
        time={form.reminderTime}
        onToggle={() => onChange('reminderEnabled', !form.reminderEnabled)}
        onTimeChange={val => onChange('reminderTime', val)}
      />

      <div className="p-4 rounded-lg border bg-ink/5 border-ink/20">
        <label className="flex items-center gap-3 cursor-pointer text-ink">
          <input
            type="checkbox"
            checked={form.hasProgression}
            onChange={e => onChange('hasProgression', e.target.checked)}
            className="w-4 h-4 cursor-pointer"
          />
          <span className="text-sm font-medium">Activar progresión de niveles</span>
        </label>
        <p className="text-xs mt-2 text-ink/60">
          Divide este hábito en 2-10 niveles progresivos para aumentar la dificultad con el tiempo
        </p>
      </div>

      <button
        type="button"
        onClick={onSubmit}
        disabled={submitting}
        className={`w-full py-3 rounded-lg text-sm font-semibold transition-all ${
          submitting ? 'opacity-50 cursor-not-allowed' : 'hover:opacity-90 active:scale-[0.98]'
        } bg-ink text-canvas`}
      >
        {submitting ? 'Guardando...' : mode === 'create' ? 'Crear hábito' : 'Guardar cambios'}
      </button>
    </div>
  );
}

export default ConfirmStep;
