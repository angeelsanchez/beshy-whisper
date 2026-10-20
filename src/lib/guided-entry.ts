import { MAX_WHISPER_LENGTH } from '@/lib/constants';

export type GuidedFranja = 'DIA' | 'NOCHE';

export interface GuidedQuestion {
  readonly id: string;
  readonly prompt: string;
  readonly lines: number;
}

export type GuidedAnswers = Readonly<Record<string, readonly string[]>>;

export { MAX_WHISPER_LENGTH };
export const GUIDED_MODE_STORAGE_KEY = 'beshy-guided-mode';

export const MAX_CUSTOM_GUIDED_QUESTIONS = 5;
export const MAX_GUIDED_PROMPT_LENGTH = 120;
export const MIN_GUIDED_LINES = 1;
export const MAX_GUIDED_LINES = 3;

const GUIDED_MODE_ON = 'on';
const ANSWER_BULLET = '–';

export const GUIDED_QUESTIONS: Readonly<Record<GuidedFranja, readonly GuidedQuestion[]>> = {
  DIA: [
    { id: 'gratitude', prompt: 'Tres cosas por las que doy gracias', lines: 3 },
    { id: 'great-day', prompt: 'Qué haría que hoy fuera un gran día', lines: 3 },
    { id: 'affirmation', prompt: 'Mi afirmación de hoy', lines: 1 },
  ],
  NOCHE: [
    { id: 'good-things', prompt: 'Tres cosas buenas de hoy', lines: 3 },
    { id: 'improve', prompt: 'Qué podría haber hecho mejor', lines: 1 },
  ],
};

export interface CustomGuidedQuestion {
  readonly prompt: string;
  readonly lines: number;
}

export type CustomGuidedQuestions = Readonly<Record<GuidedFranja, readonly CustomGuidedQuestion[]>>;

export const NO_CUSTOM_GUIDED_QUESTIONS: CustomGuidedQuestions = { DIA: [], NOCHE: [] };

export function resolveGuidedQuestions(
  franja: GuidedFranja,
  custom: readonly CustomGuidedQuestion[] = [],
): readonly GuidedQuestion[] {
  if (custom.length === 0) return GUIDED_QUESTIONS[franja];
  return custom.map((question, position) => ({
    id: `custom-${franja.toLowerCase()}-${position}`,
    prompt: question.prompt,
    lines: question.lines,
  }));
}

function isCustomGuidedQuestion(value: unknown): value is CustomGuidedQuestion {
  if (typeof value !== 'object' || value === null) return false;
  const { prompt, lines } = value as Record<string, unknown>;
  return (
    typeof prompt === 'string' &&
    prompt.length > 0 &&
    prompt.length <= MAX_GUIDED_PROMPT_LENGTH &&
    typeof lines === 'number' &&
    Number.isInteger(lines) &&
    lines >= MIN_GUIDED_LINES &&
    lines <= MAX_GUIDED_LINES
  );
}

function parseCustomList(value: unknown): readonly CustomGuidedQuestion[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isCustomGuidedQuestion)
    .slice(0, MAX_CUSTOM_GUIDED_QUESTIONS)
    .map(({ prompt, lines }) => ({ prompt, lines }));
}

export function parseCustomGuidedQuestions(value: unknown): CustomGuidedQuestions {
  if (typeof value !== 'object' || value === null) return NO_CUSTOM_GUIDED_QUESTIONS;
  const { DIA, NOCHE } = value as Record<string, unknown>;
  return { DIA: parseCustomList(DIA), NOCHE: parseCustomList(NOCHE) };
}

export function createEmptyGuidedAnswers(
  franja: GuidedFranja,
  questions: readonly GuidedQuestion[] = GUIDED_QUESTIONS[franja],
): GuidedAnswers {
  return Object.fromEntries(
    questions.map((question) => [question.id, Array<string>(question.lines).fill('')]),
  );
}

function cleanAnswer(answer: string): string {
  return answer.replace(/\s+/g, ' ').trim();
}

function composeSection(question: GuidedQuestion, answers: GuidedAnswers): string | null {
  const filled = (answers[question.id] ?? []).slice(0, question.lines).map(cleanAnswer).filter((answer) => answer.length > 0);
  if (filled.length === 0) return null;
  return [question.prompt, ...filled.map((answer) => `${ANSWER_BULLET} ${answer}`)].join('\n');
}

export function composeGuidedEntry(
  franja: GuidedFranja,
  answers: GuidedAnswers,
  questions: readonly GuidedQuestion[] = GUIDED_QUESTIONS[franja],
): string {
  return questions
    .map((question) => composeSection(question, answers))
    .filter((section): section is string => section !== null)
    .join('\n\n');
}

export function fitsWhisperLength(text: string): boolean {
  return text.length <= MAX_WHISPER_LENGTH;
}

export function readGuidedModePreference(): boolean {
  try {
    return window.localStorage.getItem(GUIDED_MODE_STORAGE_KEY) === GUIDED_MODE_ON;
  } catch {
    return false;
  }
}

export function saveGuidedModePreference(enabled: boolean): void {
  try {
    if (enabled) {
      window.localStorage.setItem(GUIDED_MODE_STORAGE_KEY, GUIDED_MODE_ON);
    } else {
      window.localStorage.removeItem(GUIDED_MODE_STORAGE_KEY);
    }
  } catch {
    // Storage can be blocked (private mode, quota); the preference is only a convenience.
  }
}
