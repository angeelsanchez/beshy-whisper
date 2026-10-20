import { describe, it, expect } from 'vitest';
import {
  createFrogSchema,
  createFrogShareSchema,
  createFrogStepsSchema,
  frogHistoryQuerySchema,
  frogIdParamSchema,
  frogReminderSchema,
  frogStepParamsSchema,
  frogTemplatesQuerySchema,
  updateFrogSchema,
  updateFrogShareSchema,
  updateFrogStepSchema,
} from '@/lib/schemas/frogs';

const UUID = '550e8400-e29b-41d4-a716-446655440000';

describe('frog schemas', () => {
  it('creates a frog with trimmed fields and today by default', () => {
    const parsed = createFrogSchema.safeParse({ title: '  Llamar al banco ', firstStep: 'Busca el número' });
    expect(parsed.success && parsed.data).toEqual({ title: 'Llamar al banco', firstStep: 'Busca el número', forDate: 'today' });
    expect(createFrogSchema.safeParse({ title: ' ', firstStep: 'x' }).success).toBe(false);
    expect(createFrogSchema.safeParse({ title: 'x', firstStep: 'y', barrier: 'pereza' }).success).toBe(false);
    expect(createFrogSchema.safeParse({ title: 'x'.repeat(121), firstStep: 'y' }).success).toBe(false);
  });

  it('requires at least one field on update', () => {
    expect(updateFrogSchema.safeParse({}).success).toBe(false);
    expect(updateFrogSchema.safeParse({ action: 'done' }).success).toBe(true);
    expect(updateFrogSchema.safeParse({ barrier: null }).success).toBe(true);
    expect(updateFrogSchema.safeParse({ action: 'eat' }).success).toBe(false);
    expect(updateFrogSchema.safeParse({ feeling: 'x'.repeat(201) }).success).toBe(false);
  });

  it('validates steps payloads', () => {
    const parsed = createFrogStepsSchema.safeParse({ texts: ['uno'] });
    expect(parsed.success && parsed.data.parentId).toBeNull();
    expect(createFrogStepsSchema.safeParse({ texts: [] }).success).toBe(false);
    expect(createFrogStepsSchema.safeParse({ texts: Array(9).fill('x') }).success).toBe(false);
    expect(createFrogStepsSchema.safeParse({ parentId: 'nope', texts: ['x'] }).success).toBe(false);
    expect(updateFrogStepSchema.safeParse({}).success).toBe(false);
    expect(updateFrogStepSchema.safeParse({ done: true }).success).toBe(true);
  });

  it('validates params and queries', () => {
    expect(frogIdParamSchema.safeParse({ frogId: UUID }).success).toBe(true);
    expect(frogStepParamsSchema.safeParse({ frogId: UUID, stepId: 'x' }).success).toBe(false);
    expect(frogTemplatesQuerySchema.safeParse({}).success).toBe(true);
    expect(frogTemplatesQuerySchema.safeParse({ barrier: 'miedo' }).success).toBe(true);
    const history = frogHistoryQuerySchema.safeParse({ limit: '5', before: '2026-10-01' });
    expect(history.success && history.data).toEqual({ limit: 5, before: '2026-10-01' });
    expect(frogHistoryQuerySchema.safeParse({ before: '2026-02-31' }).success).toBe(false);
    expect(frogHistoryQuerySchema.safeParse({ limit: '500' }).success).toBe(false);
  });

  it('limits the nudge to morning times', () => {
    expect(frogReminderSchema.safeParse({ enabled: true, time: '07:30' }).success).toBe(true);
    expect(frogReminderSchema.safeParse({ enabled: true, time: '21:00' }).success).toBe(false);
  });

  it('validates share payloads', () => {
    expect(createFrogShareSchema.safeParse({ partnerId: UUID }).success).toBe(true);
    expect(createFrogShareSchema.safeParse({ partnerId: 'x' }).success).toBe(false);
    expect(updateFrogShareSchema.safeParse({}).success).toBe(false);
    expect(updateFrogShareSchema.safeParse({ action: 'accept' }).success).toBe(true);
    expect(updateFrogShareSchema.safeParse({ sharesContent: false }).success).toBe(true);
  });
});
