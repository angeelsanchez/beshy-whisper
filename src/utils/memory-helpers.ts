export const MEMORY_MIN_AGE_DAYS = 7;
export const MEMORY_CANDIDATE_LIMIT = 60;
export const MEMORY_EXCERPT_MAX_CHARS = 140;

const MS_PER_DAY = 86_400_000;
const DAYS_PER_WEEK = 7;
const DAYS_PER_MONTH = 30;
const DAYS_PER_YEAR = 365;
const ELLIPSIS = '…';

export function buildMemoryExcerpt(text: string, maxChars: number = MEMORY_EXCERPT_MAX_CHARS): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxChars) return normalized;

  const cut = normalized.slice(0, maxChars);
  const endsOnWordBoundary = normalized.charAt(maxChars) === ' ';
  const lastSpace = cut.lastIndexOf(' ');
  const base = endsOnWordBoundary || lastSpace <= 0 ? cut : cut.slice(0, lastSpace);
  return `${base.replace(/[\s.,;:!?¡¿-]+$/, '')}${ELLIPSIS}`;
}

export function pickMemory<T>(candidates: ReadonlyArray<T>, random: () => number = Math.random): T | null {
  if (candidates.length === 0) return null;
  const index = Math.min(Math.floor(random() * candidates.length), candidates.length - 1);
  return candidates[index];
}

function plural(count: number, singular: string, pluralForm: string): string {
  return `hace ${count} ${count === 1 ? singular : pluralForm}`;
}

export function describeMemoryAge(isoDate: string, now: Date): string {
  const days = Math.max(0, Math.floor((now.getTime() - new Date(isoDate).getTime()) / MS_PER_DAY));
  if (days >= DAYS_PER_YEAR) return plural(Math.floor(days / DAYS_PER_YEAR), 'año', 'años');
  if (days >= DAYS_PER_MONTH) return plural(Math.floor(days / DAYS_PER_MONTH), 'mes', 'meses');
  if (days >= DAYS_PER_WEEK) return plural(Math.floor(days / DAYS_PER_WEEK), 'semana', 'semanas');
  return plural(days, 'día', 'días');
}

export function memoryCutoffIso(now: Date, minAgeDays: number = MEMORY_MIN_AGE_DAYS): string {
  return new Date(now.getTime() - minAgeDays * MS_PER_DAY).toISOString();
}
