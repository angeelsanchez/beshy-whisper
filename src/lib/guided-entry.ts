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

export function createEmptyGuidedAnswers(franja: GuidedFranja): GuidedAnswers {
  return Object.fromEntries(
    GUIDED_QUESTIONS[franja].map((question) => [question.id, Array<string>(question.lines).fill('')]),
  );
}

function cleanAnswer(answer: string): string {
  return answer.replace(/\s+/g, ' ').trim();
}

function composeSection(question: GuidedQuestion, answers: GuidedAnswers): string | null {
  const filled = (answers[question.id] ?? []).map(cleanAnswer).filter((answer) => answer.length > 0);
  if (filled.length === 0) return null;
  return [question.prompt, ...filled.map((answer) => `${ANSWER_BULLET} ${answer}`)].join('\n');
}

export function composeGuidedEntry(franja: GuidedFranja, answers: GuidedAnswers): string {
  return GUIDED_QUESTIONS[franja]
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
