import { CATEGORIES, ICON_OPTIONS, type TrackingType, type HabitCategory } from '@/lib/habit-templates';
import AppIcon from '@/components/AppIcon';
import HabitTabs from '@/components/HabitTabs';
import ChoiceChip from './ChoiceChip';
import FormError from './FormError';
import {
  DAY_LABELS,
  DAY_PRESETS,
  COMMON_UNITS,
  CATEGORY_KEYS,
  WEEKLY_TARGET_OPTIONS,
  TIMER_PRESETS,
} from './constants';
import { arraysEqual } from './utils';
import { WEEKDAY_ORDER } from '@/utils/date-helpers';
import type { FormState, FieldUpdater, FrequencyMode } from './types';

function TrackingTypeToggle({
  value,
  onChange,
}: {
  readonly value: TrackingType;
  readonly onChange: (val: TrackingType) => void;
}): React.ReactElement {
  const options: { key: TrackingType; label: string }[] = [
    { key: 'binary', label: 'Sí/No' },
    { key: 'quantity', label: 'Cantidad' },
    { key: 'timer', label: 'Tiempo' },
  ];

  return (
    <div>
      <span className="block text-sm font-medium mb-1 text-ink">
        Tipo de seguimiento
      </span>
      <HabitTabs
        options={options.map(opt => ({ value: opt.key, label: opt.label }))}
        value={value}
        onChange={onChange}
        ariaLabel="Tipo de seguimiento"
        role="group"
      />
    </div>
  );
}

function QuantityFields({
  targetValueStr,
  unit,
  inputCls,
  labelCls,
  onTargetChange,
  onUnitChange,
}: {
  readonly targetValueStr: string;
  readonly unit: string;
  readonly inputCls: string;
  readonly labelCls: string;
  readonly onTargetChange: (val: string) => void;
  readonly onUnitChange: (val: string) => void;
}): React.ReactElement {
  return (
    <>
      <div className="flex gap-3">
        <div className="flex-1">
          <label className={labelCls}>Objetivo *</label>
          <input
            type="number"
            value={targetValueStr}
            onChange={e => onTargetChange(e.target.value)}
            min={1}
            max={999999}
            placeholder="8"
            className={inputCls}
            inputMode="decimal"
          />
        </div>
        <div className="flex-1">
          <label className={labelCls}>Unidad *</label>
          <input
            type="text"
            value={unit}
            onChange={e => onUnitChange(e.target.value)}
            maxLength={20}
            placeholder="vasos"
            className={inputCls}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {COMMON_UNITS.map(u => (
          <ChoiceChip key={u} selected={unit === u} onClick={() => onUnitChange(u)}>
            {u}
          </ChoiceChip>
        ))}
      </div>
    </>
  );
}

function TimerFields({
  targetValueStr,
  inputCls,
  labelCls,
  onTargetChange,
}: {
  readonly targetValueStr: string;
  readonly inputCls: string;
  readonly labelCls: string;
  readonly onTargetChange: (val: string) => void;
}): React.ReactElement {
  return (
    <>
      <div>
        <label className={labelCls}>Objetivo en minutos *</label>
        <input
          type="number"
          value={targetValueStr}
          onChange={e => onTargetChange(e.target.value)}
          min={1}
          max={999999}
          placeholder="30"
          className={inputCls}
          inputMode="decimal"
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {TIMER_PRESETS.map(mins => (
          <ChoiceChip
            key={mins}
            selected={targetValueStr === String(mins)}
            onClick={() => onTargetChange(String(mins))}
          >
            {mins} min
          </ChoiceChip>
        ))}
      </div>
    </>
  );
}

function CategorySelector({
  value,
  onChange,
}: {
  readonly value: HabitCategory | null;
  readonly onChange: (val: HabitCategory | null) => void;
}): React.ReactElement {
  return (
    <div>
      <span className="block text-sm font-medium mb-2 text-ink">
        Categoría
      </span>
      <div className="flex flex-wrap gap-1.5">
        {CATEGORY_KEYS.map(key => {
          const cat = CATEGORIES[key];
          const isSelected = value === key;
          return (
            <ChoiceChip key={key} selected={isSelected} onClick={() => onChange(isSelected ? null : key)}>
              <AppIcon identifier={cat.icon} type="category" className="w-3.5 h-3.5" />
              <span>{cat.label}</span>
            </ChoiceChip>
          );
        })}
      </div>
    </div>
  );
}

function DaySelector({
  targetDays,
  onToggle,
  onPreset,
}: {
  readonly targetDays: readonly number[];
  readonly onToggle: (day: number) => void;
  readonly onPreset: (days: number[]) => void;
}): React.ReactElement {
  return (
    <div>
      <span className="block text-sm font-medium mb-2 text-ink">
        Días
      </span>
      <div className="flex gap-1.5 mb-2">
        {WEEKDAY_ORDER.map((dayIndex) => {
          const isSelected = targetDays.includes(dayIndex);
          return (
            <ChoiceChip
              key={dayIndex}
              selected={isSelected}
              onClick={() => onToggle(dayIndex)}
              className="flex-1 py-2"
            >
              {DAY_LABELS[dayIndex]}
            </ChoiceChip>
          );
        })}
      </div>
      <div className="flex gap-2">
        {DAY_PRESETS.map(preset => (
          <ChoiceChip
            key={preset.label}
            selected={arraysEqual(targetDays, preset.days)}
            onClick={() => onPreset([...preset.days])}
          >
            {preset.label}
          </ChoiceChip>
        ))}
      </div>
    </div>
  );
}

function FrequencySection({
  form,
  onChange,
  onDayToggle,
  onDayPreset,
}: {
  readonly form: FormState;
  readonly onChange: FieldUpdater;
  readonly onDayToggle: (day: number) => void;
  readonly onDayPreset: (days: number[]) => void;
}): React.ReactElement {
  const modeOptions: { value: FrequencyMode; label: string }[] = [
    { value: 'specific_days', label: 'Días específicos' },
    { value: 'weekly_count', label: 'X días/semana' },
  ];

  return (
    <div>
      <span className="block text-sm font-medium mb-2 text-ink">
        Frecuencia
      </span>
      <div className="mb-3">
        <HabitTabs
          options={modeOptions}
          value={form.frequencyMode}
          onChange={mode => onChange('frequencyMode', mode)}
          ariaLabel="Frecuencia"
          role="group"
        />
      </div>

      {form.frequencyMode === 'specific_days' ? (
        <DaySelector
          targetDays={form.targetDays}
          onToggle={onDayToggle}
          onPreset={onDayPreset}
        />
      ) : (
        <div>
          <span className="block text-meta mb-2 text-ink/70">
            Cumple cualquier día de la semana
          </span>
          <div className="flex gap-1.5">
            {WEEKLY_TARGET_OPTIONS.map(n => (
              <ChoiceChip
                key={n}
                selected={form.weeklyTargetStr === n.toString()}
                onClick={() => onChange('weeklyTargetStr', n.toString())}
                className="flex-1 py-2"
              >
                {n}
              </ChoiceChip>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function IconPicker({
  value,
  onChange,
}: {
  readonly value: string;
  readonly onChange: (val: string) => void;
}): React.ReactElement {
  return (
    <div>
      <span className="block text-sm font-medium mb-2 text-ink">
        Icono
      </span>
      <div className="flex flex-wrap gap-2">
        {ICON_OPTIONS.map(iconId => (
          <ChoiceChip
            key={iconId}
            selected={value === iconId}
            onClick={() => onChange(value === iconId ? '' : iconId)}
            ariaLabel={iconId}
            className="w-9 h-9 !p-0"
          >
            <AppIcon identifier={iconId} type="habit" className="w-5 h-5" />
          </ChoiceChip>
        ))}
      </div>
    </div>
  );
}

function ConfigureStep({
  form,
  error,
  onChange,
  onDayToggle,
  onDayPreset,
  onNext,
}: {
  readonly form: FormState;
  readonly error: string | null;
  readonly onChange: FieldUpdater;
  readonly onDayToggle: (day: number) => void;
  readonly onDayPreset: (days: number[]) => void;
  readonly onNext: () => void;
}): React.ReactElement {
  const inputCls = `w-full px-3 py-2 rounded-lg border text-sm border-ink/20 text-ink placeholder:text-ink/60 bg-field`;
  const labelCls = `block text-sm font-medium mb-1 text-ink`;

  return (
    <div className="space-y-4">
      {error && <FormError message={error} />}

      <div>
        <label className={labelCls}>Nombre *</label>
        <input
          type="text"
          value={form.name}
          onChange={e => onChange('name', e.target.value)}
          maxLength={100}
          placeholder="Ej: Leer 20 minutos"
          className={inputCls}
          autoFocus
        />
      </div>

      <div>
        <label className={labelCls}>Descripción</label>
        <input
          type="text"
          value={form.description}
          onChange={e => onChange('description', e.target.value)}
          maxLength={500}
          placeholder="Descripción opcional"
          className={inputCls}
        />
      </div>

      <div className="p-3 rounded-lg border border-ink/10 space-y-3">
        <p className="text-meta text-ink/70">
          Los hábitos se quedan cuando sabes exactamente cuándo y qué vas a hacer.
        </p>
        <div>
          <label className={labelCls}>¿Después de qué? *</label>
          <input
            type="text"
            value={form.ifThenCue}
            onChange={e => onChange('ifThenCue', e.target.value)}
            maxLength={120}
            placeholder="Ej: después de desayunar"
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>¿Qué harás? *</label>
          <input
            type="text"
            value={form.ifThenAction}
            onChange={e => onChange('ifThenAction', e.target.value)}
            maxLength={120}
            placeholder="Ej: leo 20 minutos"
            className={inputCls}
          />
        </div>
      </div>

      <TrackingTypeToggle
        value={form.trackingType}
        onChange={val => onChange('trackingType', val)}
      />

      {form.trackingType === 'quantity' && (
        <QuantityFields
          targetValueStr={form.targetValueStr}
          unit={form.unit}
          inputCls={inputCls}
          labelCls={labelCls}
          onTargetChange={val => onChange('targetValueStr', val)}
          onUnitChange={val => onChange('unit', val)}
        />
      )}

      {form.trackingType === 'timer' && (
        <TimerFields
          targetValueStr={form.targetValueStr}
          inputCls={inputCls}
          labelCls={labelCls}
          onTargetChange={val => onChange('targetValueStr', val)}
        />
      )}

      <CategorySelector
        value={form.category}
        onChange={val => onChange('category', val)}
      />

      <FrequencySection
        form={form}
        onChange={onChange}
        onDayToggle={onDayToggle}
        onDayPreset={onDayPreset}
      />

      <IconPicker
        value={form.icon}
        onChange={val => onChange('icon', val)}
      />

      <button
        type="button"
        onClick={onNext}
        disabled={!form.name.trim()}
        className="w-full py-3 rounded-lg text-sm font-semibold transition-opacity bg-ink text-canvas active:opacity-60 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        Siguiente
      </button>
    </div>
  );
}

export default ConfigureStep;
