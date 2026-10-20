'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { CircleAlert } from 'lucide-react';
import InitiativeSheet from '@/components/InitiativeSheet';
import {
  buildCreatePayload,
  buildEditPayload,
  emptyFormValues,
  mapFieldErrors,
  validateInitiativeForm,
  valuesFromInitiative,
  type FieldErrors,
  type FormMode,
  type InitiativeFormValues,
  type TrackingType,
} from '@/components/initiative-form';
import { PRO_MAX_PARTICIPANTS } from '@/app/api/initiatives/initiative-limits';
import { getTodayDate } from '@/utils/date-helpers';
import type { Initiative } from '@/types/initiative';

interface InitiativeCreateSheetProps {
  readonly isAdmin: boolean;
  readonly onClose: () => void;
  readonly initiative?: Initiative;
  readonly onSaved?: (initiative: Initiative) => void;
}

interface ApiErrorBody {
  readonly error?: string;
  readonly details?: { readonly fieldErrors?: Record<string, string[] | undefined> };
}

const TRACKING_OPTIONS: ReadonlyArray<{ readonly value: TrackingType; readonly label: string }> = [
  { value: 'binary', label: 'Check diario' },
  { value: 'quantity', label: 'Cantidad' },
  { value: 'timer', label: 'Temporizador' },
];

const INPUT_CLASS =
  'w-full min-w-0 rounded-lg border border-ink/10 bg-canvas px-3 py-2 text-base text-ink focus:border-ink focus:outline-none sm:text-sm';

interface FieldProps {
  readonly id: string;
  readonly label: string;
  readonly error?: string;
  readonly hint?: string;
  readonly children: React.ReactNode;
}

function Field({ id, label, error, hint, children }: FieldProps): React.ReactElement {
  return (
    <div className="min-w-0 space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-meta text-ink/60">{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className="flex items-center gap-1.5 text-meta font-medium text-ink">
          <CircleAlert className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          {error}
        </p>
      )}
    </div>
  );
}

interface TrackingSelectorProps {
  readonly value: TrackingType;
  readonly onChange: (value: TrackingType) => void;
}

function TrackingSelector({ value, onChange }: TrackingSelectorProps): React.ReactElement {
  return (
    <div className="space-y-1">
      <span id="initiative-tracking-label" className="block text-sm font-medium text-ink">
        Tipo de seguimiento
      </span>
      <div role="radiogroup" aria-labelledby="initiative-tracking-label" className="flex border-b border-ink/10">
        {TRACKING_OPTIONS.map(option => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            onClick={() => onChange(option.value)}
            className={`-mb-px flex-1 border-b-2 py-2 text-sm font-medium transition-colors ${
              value === option.value ? 'border-ink text-ink' : 'border-transparent text-ink/70'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

interface FormFieldsProps {
  readonly values: InitiativeFormValues;
  readonly errors: FieldErrors;
  readonly mode: FormMode;
  readonly isAdmin: boolean;
  readonly onChange: (patch: Partial<InitiativeFormValues>) => void;
}

function CoreFields({ values, errors, onChange }: FormFieldsProps): React.ReactElement {
  return (
    <>
      <Field id="initiative-name" label="Nombre" error={errors.name}>
        <input
          id="initiative-name"
          type="text"
          maxLength={100}
          value={values.name}
          onChange={e => onChange({ name: e.target.value })}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? 'initiative-name-error' : undefined}
          className={INPUT_CLASS}
        />
      </Field>
      <Field id="initiative-description" label="Descripción" error={errors.description}>
        <textarea
          id="initiative-description"
          rows={3}
          maxLength={500}
          value={values.description}
          onChange={e => onChange({ description: e.target.value })}
          aria-invalid={Boolean(errors.description)}
          aria-describedby={errors.description ? 'initiative-description-error' : undefined}
          className={`${INPUT_CLASS} resize-none`}
        />
      </Field>
    </>
  );
}

function TrackingFields({ values, errors, onChange }: FormFieldsProps): React.ReactElement {
  return (
    <>
      <TrackingSelector value={values.trackingType} onChange={trackingType => onChange({ trackingType })} />
      {values.trackingType !== 'binary' && (
        <div className="grid grid-cols-2 gap-3">
          <Field id="initiative-target" label="Meta diaria" error={errors.targetValue}>
            <input
              id="initiative-target"
              type="number"
              inputMode="decimal"
              min={0}
              value={values.targetValue}
              onChange={e => onChange({ targetValue: e.target.value })}
              aria-invalid={Boolean(errors.targetValue)}
              className={INPUT_CLASS}
            />
          </Field>
          <Field id="initiative-unit" label="Unidad" error={errors.unit}>
            <input
              id="initiative-unit"
              type="text"
              maxLength={20}
              value={values.unit}
              onChange={e => onChange({ unit: e.target.value })}
              aria-invalid={Boolean(errors.unit)}
              className={INPUT_CLASS}
            />
          </Field>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field id="initiative-start" label="Inicio" error={errors.startDate}>
          <input
            id="initiative-start"
            type="date"
            value={values.startDate}
            onChange={e => onChange({ startDate: e.target.value })}
            aria-invalid={Boolean(errors.startDate)}
            className={INPUT_CLASS}
          />
        </Field>
        <Field id="initiative-end" label="Fin (opcional)" error={errors.endDate}>
          <input
            id="initiative-end"
            type="date"
            value={values.endDate}
            onChange={e => onChange({ endDate: e.target.value })}
            aria-invalid={Boolean(errors.endDate)}
            className={INPUT_CLASS}
          />
        </Field>
      </div>
    </>
  );
}

function LimitFields({ values, errors, isAdmin, onChange }: FormFieldsProps): React.ReactElement {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field
        id="initiative-max"
        label="Máx. participantes"
        error={errors.maxParticipants}
        hint={isAdmin ? undefined : `Hasta ${PRO_MAX_PARTICIPANTS} personas`}
      >
        <input
          id="initiative-max"
          type="number"
          inputMode="numeric"
          min={1}
          value={values.maxParticipants}
          onChange={e => onChange({ maxParticipants: e.target.value })}
          aria-invalid={Boolean(errors.maxParticipants)}
          className={INPUT_CLASS}
        />
      </Field>
      <Field id="initiative-reminder" label="Recordatorio" error={errors.reminderTime}>
        <input
          id="initiative-reminder"
          type="time"
          value={values.reminderTime}
          onChange={e => onChange({ reminderTime: e.target.value })}
          aria-invalid={Boolean(errors.reminderTime)}
          className={INPUT_CLASS}
        />
      </Field>
    </div>
  );
}

async function readErrorBody(res: Response): Promise<ApiErrorBody> {
  try {
    return (await res.json()) as ApiErrorBody;
  } catch {
    return {};
  }
}

export default function InitiativeCreateSheet({
  isAdmin,
  onClose,
  initiative,
  onSaved,
}: InitiativeCreateSheetProps): React.ReactElement {
  const router = useRouter();
  const mode: FormMode = initiative ? 'edit' : 'create';
  const [values, setValues] = useState<InitiativeFormValues>(() =>
    initiative ? valuesFromInitiative(initiative) : emptyFormValues(getTodayDate())
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleChange = useCallback((patch: Partial<InitiativeFormValues>) => {
    setValues(prev => ({ ...prev, ...patch }));
  }, []);

  const submit = useCallback(async (): Promise<void> => {
    const isEdit = initiative !== undefined;
    const res = await fetch(isEdit ? `/api/initiatives/${initiative.id}` : '/api/initiatives', {
      method: isEdit ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(isEdit ? buildEditPayload(values) : buildCreatePayload(values)),
    });

    if (!res.ok) {
      const body = await readErrorBody(res);
      const fieldErrors = mapFieldErrors(body.details?.fieldErrors ?? {});
      setErrors(fieldErrors);
      setFormError(Object.keys(fieldErrors).length > 0 ? null : body.error ?? 'No se pudo guardar la iniciativa');
      return;
    }

    const data = (await res.json()) as { initiative: Initiative };
    if (isEdit) {
      onSaved?.(data.initiative);
      return;
    }
    window.dispatchEvent(new Event('initiatives-changed'));
    onClose();
    router.push(`/initiatives/${data.initiative.id}`);
  }, [initiative, values, onSaved, onClose, router]);

  const handleSubmit = useCallback(async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    const validation = validateInitiativeForm({ values, mode, isAdmin });
    setErrors(validation);
    setFormError(null);
    if (Object.keys(validation).length > 0) return;

    setSubmitting(true);
    try {
      await submit();
    } catch {
      setFormError('Error de conexión. Inténtalo de nuevo.');
    } finally {
      setSubmitting(false);
    }
  }, [values, mode, isAdmin, submit]);

  const fieldProps: FormFieldsProps = { values, errors, mode, isAdmin, onChange: handleChange };
  const isEdit = mode === 'edit';

  return (
    <InitiativeSheet
      title={isEdit ? 'Editar iniciativa' : 'Crear iniciativa'}
      titleId="initiative-form-title"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <CoreFields {...fieldProps} />
        {!isEdit && <TrackingFields {...fieldProps} />}
        <LimitFields {...fieldProps} />

        {formError && (
          <p role="alert" className="flex items-center gap-1.5 text-sm font-medium text-ink">
            <CircleAlert className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className={`w-full rounded-full bg-ink py-3 text-sm font-semibold text-canvas transition-opacity ${
            submitting ? 'cursor-not-allowed opacity-50' : 'active:opacity-60'
          }`}
        >
          {submitting ? 'Guardando...' : isEdit ? 'Guardar cambios' : 'Crear iniciativa'}
        </button>
      </form>
    </InitiativeSheet>
  );
}
