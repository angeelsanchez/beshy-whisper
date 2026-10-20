import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  GUIDED_MODE_STORAGE_KEY,
  GUIDED_QUESTIONS,
  MAX_WHISPER_LENGTH,
  composeGuidedEntry,
  createEmptyGuidedAnswers,
  fitsWhisperLength,
  parseCustomGuidedQuestions,
  readGuidedModePreference,
  resolveGuidedQuestions,
  saveGuidedModePreference,
} from '../guided-entry';

describe('GUIDED_QUESTIONS', () => {
  it('defines the morning questions with their line counts', () => {
    expect(GUIDED_QUESTIONS.DIA.map((q) => [q.prompt, q.lines])).toEqual([
      ['Tres cosas por las que doy gracias', 3],
      ['Qué haría que hoy fuera un gran día', 3],
      ['Mi afirmación de hoy', 1],
    ]);
  });

  it('defines the evening questions with their line counts', () => {
    expect(GUIDED_QUESTIONS.NOCHE.map((q) => [q.prompt, q.lines])).toEqual([
      ['Tres cosas buenas de hoy', 3],
      ['Qué podría haber hecho mejor', 1],
    ]);
  });

  it('uses unique ids', () => {
    const ids = [...GUIDED_QUESTIONS.DIA, ...GUIDED_QUESTIONS.NOCHE].map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('createEmptyGuidedAnswers', () => {
  it('creates one empty slot per line of every question', () => {
    expect(createEmptyGuidedAnswers('DIA')).toEqual({
      gratitude: ['', '', ''],
      'great-day': ['', '', ''],
      affirmation: [''],
    });
    expect(createEmptyGuidedAnswers('NOCHE')).toEqual({
      'good-things': ['', '', ''],
      improve: [''],
    });
  });
});

describe('composeGuidedEntry', () => {
  it('returns an empty string when everything is empty', () => {
    expect(composeGuidedEntry('DIA', createEmptyGuidedAnswers('DIA'))).toBe('');
    expect(composeGuidedEntry('NOCHE', {})).toBe('');
  });

  it('returns an empty string when answers are only whitespace', () => {
    expect(composeGuidedEntry('DIA', { gratitude: ['  ', '\n', '\t'] })).toBe('');
  });

  it('writes the heading and one bullet per non-empty answer', () => {
    const text = composeGuidedEntry('DIA', { gratitude: ['Mi familia', '', 'El café'] });
    expect(text).toBe('Tres cosas por las que doy gracias\n– Mi familia\n– El café');
  });

  it('skips unanswered questions entirely and separates sections with a blank line', () => {
    const text = composeGuidedEntry('DIA', {
      gratitude: ['Salud', '', ''],
      'great-day': ['', '', ''],
      affirmation: ['Puedo con esto'],
    });
    expect(text).toBe('Tres cosas por las que doy gracias\n– Salud\n\nMi afirmación de hoy\n– Puedo con esto');
  });

  it('composes the evening questions', () => {
    const text = composeGuidedEntry('NOCHE', {
      'good-things': ['Una buena charla'],
      improve: ['Escuchar más'],
    });
    expect(text).toBe(
      'Tres cosas buenas de hoy\n– Una buena charla\n\nQué podría haber hecho mejor\n– Escuchar más',
    );
  });

  it('ignores answers that belong to the other franja', () => {
    expect(composeGuidedEntry('NOCHE', { gratitude: ['Salud'] })).toBe('');
  });

  it('trims answers and collapses inner line breaks', () => {
    const text = composeGuidedEntry('NOCHE', { improve: ['  descansar \n  más  '] });
    expect(text).toBe('Qué podría haber hecho mejor\n– descansar más');
  });
});

describe('resolveGuidedQuestions', () => {
  it('returns the default questions when there are no custom ones', () => {
    expect(resolveGuidedQuestions('DIA')).toBe(GUIDED_QUESTIONS.DIA);
    expect(resolveGuidedQuestions('NOCHE', [])).toBe(GUIDED_QUESTIONS.NOCHE);
  });

  it('maps custom questions to franja-scoped positional ids', () => {
    expect(
      resolveGuidedQuestions('NOCHE', [
        { prompt: 'Qué aprendí', lines: 2 },
        { prompt: 'Qué suelto', lines: 1 },
      ]),
    ).toEqual([
      { id: 'custom-noche-0', prompt: 'Qué aprendí', lines: 2 },
      { id: 'custom-noche-1', prompt: 'Qué suelto', lines: 1 },
    ]);
  });
});

describe('parseCustomGuidedQuestions', () => {
  it('returns empty lists for anything that is not an object', () => {
    expect(parseCustomGuidedQuestions(null)).toEqual({ DIA: [], NOCHE: [] });
    expect(parseCustomGuidedQuestions('x')).toEqual({ DIA: [], NOCHE: [] });
    expect(parseCustomGuidedQuestions({})).toEqual({ DIA: [], NOCHE: [] });
  });

  it('keeps valid questions and drops malformed ones', () => {
    const parsed = parseCustomGuidedQuestions({
      DIA: [
        { prompt: 'Valida', lines: 2, extra: true },
        { prompt: '', lines: 1 },
        { prompt: 'x'.repeat(121), lines: 1 },
        { prompt: 'Sin líneas' },
        { prompt: 'Cuatro', lines: 4 },
        { prompt: 'Cero', lines: 0 },
        { prompt: 'Decimal', lines: 1.5 },
        'texto',
        null,
      ],
      NOCHE: 'no-es-lista',
    });
    expect(parsed).toEqual({ DIA: [{ prompt: 'Valida', lines: 2 }], NOCHE: [] });
  });

  it('caps each franja at five questions', () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ prompt: `P${i}`, lines: 1 }));
    expect(parseCustomGuidedQuestions({ NOCHE: many }).NOCHE).toHaveLength(5);
  });
});

describe('custom questions in composition', () => {
  const questions = resolveGuidedQuestions('DIA', [{ prompt: 'Mi intención', lines: 2 }]);

  it('creates empty answers for custom questions', () => {
    expect(createEmptyGuidedAnswers('DIA', questions)).toEqual({ 'custom-dia-0': ['', ''] });
  });

  it('composes plain text with the custom prompts', () => {
    expect(composeGuidedEntry('DIA', { 'custom-dia-0': ['Calma', 'Foco'] }, questions)).toBe(
      'Mi intención\n– Calma\n– Foco',
    );
  });

  it('ignores answer lines beyond the question line count', () => {
    expect(composeGuidedEntry('DIA', { 'custom-dia-0': ['Calma', 'Foco', 'Oculta'] }, questions)).toBe(
      'Mi intención\n– Calma\n– Foco',
    );
  });
});

describe('fitsWhisperLength', () => {
  it('accepts text up to the whisper limit and rejects longer text', () => {
    expect(MAX_WHISPER_LENGTH).toBe(300);
    expect(fitsWhisperLength('')).toBe(true);
    expect(fitsWhisperLength('a'.repeat(MAX_WHISPER_LENGTH))).toBe(true);
    expect(fitsWhisperLength('a'.repeat(MAX_WHISPER_LENGTH + 1))).toBe(false);
  });
});

describe('guided mode preference', () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('is off by default', () => {
    expect(readGuidedModePreference()).toBe(false);
  });

  it('remembers the preference once enabled', () => {
    saveGuidedModePreference(true);
    expect(window.localStorage.getItem(GUIDED_MODE_STORAGE_KEY)).toBe('on');
    expect(readGuidedModePreference()).toBe(true);
  });

  it('forgets the preference when disabled', () => {
    saveGuidedModePreference(true);
    saveGuidedModePreference(false);
    expect(window.localStorage.getItem(GUIDED_MODE_STORAGE_KEY)).toBeNull();
    expect(readGuidedModePreference()).toBe(false);
  });

  it('falls back to off when storage cannot be read', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readGuidedModePreference()).toBe(false);
  });

  it('does not throw when storage cannot be written', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => saveGuidedModePreference(true)).not.toThrow();
    expect(() => saveGuidedModePreference(false)).not.toThrow();
  });
});
