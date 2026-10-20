import { describe, it, expect } from 'vitest';
import { updateGuidedQuestionsSchema } from '../guided-questions';

const valid = { franja: 'DIA', questions: [{ prompt: 'Mi intención', lines: 2 }] };

describe('updateGuidedQuestionsSchema', () => {
  it('accepts a valid payload and trims the prompt', () => {
    const result = updateGuidedQuestionsSchema.safeParse({
      franja: 'NOCHE',
      questions: [{ prompt: '  Qué aprendí  ', lines: 3 }],
    });
    expect(result.success && result.data.questions[0].prompt).toBe('Qué aprendí');
  });

  it('accepts an empty list to restore the defaults', () => {
    expect(updateGuidedQuestionsSchema.safeParse({ franja: 'DIA', questions: [] }).success).toBe(true);
  });

  it('rejects an unknown franja', () => {
    expect(updateGuidedQuestionsSchema.safeParse({ ...valid, franja: 'SEMANA' }).success).toBe(false);
  });

  it('rejects more than five questions', () => {
    const questions = Array.from({ length: 6 }, () => ({ prompt: 'P', lines: 1 }));
    expect(updateGuidedQuestionsSchema.safeParse({ franja: 'DIA', questions }).success).toBe(false);
  });

  it.each([
    ['empty prompt', { prompt: '   ', lines: 1 }],
    ['prompt over 120 characters', { prompt: 'x'.repeat(121), lines: 1 }],
    ['prompt with a line break', { prompt: 'a\nb', lines: 1 }],
    ['zero lines', { prompt: 'P', lines: 0 }],
    ['four lines', { prompt: 'P', lines: 4 }],
    ['fractional lines', { prompt: 'P', lines: 1.5 }],
    ['string lines', { prompt: 'P', lines: '2' }],
  ])('rejects %s', (_label, question) => {
    expect(updateGuidedQuestionsSchema.safeParse({ franja: 'DIA', questions: [question] }).success).toBe(false);
  });

  it('accepts a prompt of exactly 120 characters', () => {
    const result = updateGuidedQuestionsSchema.safeParse({
      franja: 'DIA',
      questions: [{ prompt: 'x'.repeat(120), lines: 1 }],
    });
    expect(result.success).toBe(true);
  });
});
