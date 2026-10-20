import type { ZodError } from 'zod';
import { createInitiativeSchema, updateInitiativeSchema } from '@/lib/schemas/initiatives';
import type { Initiative } from '@/types/initiative';
import { PRO_MAX_PARTICIPANTS } from '@/app/api/initiatives/initiative-limits';

export type TrackingType = Initiative['tracking_type'];
export type FormMode = 'create' | 'edit';
export type FieldErrors = Readonly<Record<string, string>>;

export interface InitiativeFormValues {
  readonly name: string;
  readonly description: string;
  readonly trackingType: TrackingType;
  readonly targetValue: string;
  readonly unit: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly maxParticipants: string;
  readonly reminderTime: string;
}

interface ValidateParams {
  readonly values: InitiativeFormValues;
  readonly mode: FormMode;
  readonly isAdmin: boolean;
}

export const FIELD_MESSAGES: Readonly<Record<string, string>> = {
  name: 'Escribe un nombre de hasta 100 caracteres',
  description: 'Escribe una descripción de hasta 500 caracteres',
  targetValue: 'Indica una meta y su unidad',
  unit: 'Indica una unidad de hasta 20 caracteres',
  startDate: 'Elige una fecha de inicio válida',
  endDate: 'La fecha de fin debe ser posterior a la de inicio',
  maxParticipants: `Elige entre 1 y ${PRO_MAX_PARTICIPANTS} participantes`,
  reminderTime: 'Elige una hora válida',
};

export function emptyFormValues(today: string): InitiativeFormValues {
  return {
    name: '',
    description: '',
    trackingType: 'binary',
    targetValue: '',
    unit: '',
    startDate: today,
    endDate: '',
    maxParticipants: String(PRO_MAX_PARTICIPANTS),
    reminderTime: '',
  };
}

export function valuesFromInitiative(initiative: Initiative): InitiativeFormValues {
  return {
    name: initiative.name,
    description: initiative.description,
    trackingType: initiative.tracking_type,
    targetValue: initiative.target_value === null ? '' : String(initiative.target_value),
    unit: initiative.unit ?? '',
    startDate: initiative.start_date,
    endDate: initiative.end_date ?? '',
    maxParticipants: initiative.max_participants === null ? '' : String(initiative.max_participants),
    reminderTime: initiative.reminder_time ?? '',
  };
}

function toNumberOrUndefined(raw: string): number | undefined {
  const trimmed = raw.trim();
  return trimmed === '' ? undefined : Number(trimmed);
}

export function buildCreatePayload(values: InitiativeFormValues): Record<string, unknown> {
  const isMeasured = values.trackingType !== 'binary';
  return {
    name: values.name,
    description: values.description,
    trackingType: values.trackingType,
    startDate: values.startDate,
    ...(isMeasured && {
      targetValue: toNumberOrUndefined(values.targetValue),
      unit: values.unit || undefined,
    }),
    endDate: values.endDate || undefined,
    maxParticipants: toNumberOrUndefined(values.maxParticipants),
    reminderTime: values.reminderTime || undefined,
  };
}

export function buildEditPayload(values: InitiativeFormValues): Record<string, unknown> {
  return {
    name: values.name,
    description: values.description,
    maxParticipants: toNumberOrUndefined(values.maxParticipants) ?? null,
    reminderTime: values.reminderTime || null,
  };
}

export function mapFieldErrors(fieldErrors: Readonly<Record<string, ReadonlyArray<string> | undefined>>): FieldErrors {
  const mapped: Record<string, string> = {};
  for (const [field, messages] of Object.entries(fieldErrors)) {
    if (messages && messages.length > 0) mapped[field] = FIELD_MESSAGES[field] ?? messages[0];
  }
  return mapped;
}

function collectZodErrors(error: ZodError): FieldErrors {
  return mapFieldErrors(error.flatten().fieldErrors as Record<string, string[] | undefined>);
}

function exceedsParticipantsCap(raw: string): boolean {
  const value = toNumberOrUndefined(raw);
  return value !== undefined && value > PRO_MAX_PARTICIPANTS;
}

export function validateInitiativeForm({ values, mode, isAdmin }: ValidateParams): FieldErrors {
  const result = mode === 'create'
    ? createInitiativeSchema.safeParse(buildCreatePayload(values))
    : updateInitiativeSchema.safeParse(buildEditPayload(values));

  const errors: Record<string, string> = result.success ? {} : { ...collectZodErrors(result.error) };

  const needsCap = !isAdmin && (exceedsParticipantsCap(values.maxParticipants)
    || (mode === 'edit' && values.maxParticipants.trim() === ''));
  if (needsCap) errors.maxParticipants = FIELD_MESSAGES.maxParticipants;

  return errors;
}
