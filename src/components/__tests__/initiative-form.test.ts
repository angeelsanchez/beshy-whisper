import { describe, it, expect } from 'vitest';
import {
  buildCreatePayload,
  buildEditPayload,
  emptyFormValues,
  mapFieldErrors,
  validateInitiativeForm,
  valuesFromInitiative,
} from '../initiative-form';
import type { Initiative } from '@/types/initiative';

const validValues = { ...emptyFormValues('2026-11-01'), name: 'Leer', description: 'Veinte minutos al día' };

const initiative: Initiative = {
  id: 'i1',
  creator_id: 'u1',
  name: 'Correr',
  description: 'Salir a correr',
  icon: null,
  color: '#4A2E1B',
  category: null,
  tracking_type: 'quantity',
  target_value: 5,
  unit: 'km',
  start_date: '2026-11-01',
  end_date: '2026-12-01',
  max_participants: 10,
  participant_count: 1,
  is_active: true,
  reminder_time: '08:30',
  community_streak: 0,
  created_at: '',
  updated_at: '',
};

describe('emptyFormValues', () => {
  it('defaults to a binary initiative starting today with the Pro participants cap', () => {
    expect(emptyFormValues('2026-11-01')).toMatchObject({
      trackingType: 'binary',
      startDate: '2026-11-01',
      maxParticipants: '20',
    });
  });
});

describe('valuesFromInitiative', () => {
  it('maps the initiative to form strings', () => {
    expect(valuesFromInitiative(initiative)).toMatchObject({
      targetValue: '5',
      unit: 'km',
      endDate: '2026-12-01',
      maxParticipants: '10',
      reminderTime: '08:30',
    });
  });

  it('maps null fields to empty strings', () => {
    const values = valuesFromInitiative({
      ...initiative,
      target_value: null,
      unit: null,
      end_date: null,
      max_participants: null,
      reminder_time: null,
    });
    expect(values).toMatchObject({ targetValue: '', unit: '', endDate: '', maxParticipants: '', reminderTime: '' });
  });
});

describe('buildCreatePayload', () => {
  it('omits target and unit for binary initiatives', () => {
    const payload = buildCreatePayload({ ...validValues, targetValue: '5', unit: 'km' });
    expect(payload).not.toHaveProperty('targetValue');
    expect(payload).not.toHaveProperty('unit');
    expect(payload).toMatchObject({ maxParticipants: 20, endDate: undefined, reminderTime: undefined });
  });

  it('includes numeric target and unit for measured initiatives', () => {
    const payload = buildCreatePayload({ ...validValues, trackingType: 'timer', targetValue: '30', unit: 'min' });
    expect(payload).toMatchObject({ trackingType: 'timer', targetValue: 30, unit: 'min' });
  });

  it('sends undefined when maxParticipants is blank', () => {
    expect(buildCreatePayload({ ...validValues, maxParticipants: ' ' })).toMatchObject({ maxParticipants: undefined });
  });
});

describe('buildEditPayload', () => {
  it('sends only editable fields and null for cleared ones', () => {
    expect(buildEditPayload({ ...validValues, maxParticipants: '', reminderTime: '' })).toEqual({
      name: 'Leer',
      description: 'Veinte minutos al día',
      maxParticipants: null,
      reminderTime: null,
    });
  });
});

describe('mapFieldErrors', () => {
  it('uses Spanish copy per field and skips empty entries', () => {
    const mapped = mapFieldErrors({ name: ['Required'], endDate: [], extra: ['Algo'], other: undefined });
    expect(mapped.name).toContain('nombre');
    expect(mapped.extra).toBe('Algo');
    expect(mapped).not.toHaveProperty('endDate');
    expect(mapped).not.toHaveProperty('other');
  });
});

describe('validateInitiativeForm', () => {
  it('accepts a valid create form', () => {
    expect(validateInitiativeForm({ values: validValues, mode: 'create', isAdmin: false })).toEqual({});
  });

  it('flags empty name and description', () => {
    const errors = validateInitiativeForm({ values: emptyFormValues('2026-11-01'), mode: 'create', isAdmin: false });
    expect(Object.keys(errors).sort()).toEqual(['description', 'name']);
  });

  it('requires target and unit for quantity initiatives', () => {
    const errors = validateInitiativeForm({
      values: { ...validValues, trackingType: 'quantity' },
      mode: 'create',
      isAdmin: false,
    });
    expect(errors.targetValue).toBeDefined();
  });

  it('flags an end date before the start date', () => {
    const errors = validateInitiativeForm({
      values: { ...validValues, endDate: '2026-10-01' },
      mode: 'create',
      isAdmin: false,
    });
    expect(errors.endDate).toBeDefined();
  });

  it('caps participants at 20 for non-admins but not for admins', () => {
    const values = { ...validValues, maxParticipants: '21' };
    expect(validateInitiativeForm({ values, mode: 'create', isAdmin: false }).maxParticipants).toBeDefined();
    expect(validateInitiativeForm({ values, mode: 'create', isAdmin: true })).toEqual({});
  });

  it('does not let non-admins clear the participants limit when editing', () => {
    const values = { ...validValues, maxParticipants: '' };
    expect(validateInitiativeForm({ values, mode: 'edit', isAdmin: false }).maxParticipants).toBeDefined();
    expect(validateInitiativeForm({ values, mode: 'edit', isAdmin: true })).toEqual({});
  });

  it('validates the edit payload with the update schema', () => {
    const errors = validateInitiativeForm({
      values: { ...validValues, name: '' },
      mode: 'edit',
      isAdmin: false,
    });
    expect(errors.name).toBeDefined();
  });
});
