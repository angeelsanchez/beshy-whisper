import { z } from 'zod';
import type { GuidedAnswers } from '@/lib/guided-entry';

export type WhisperDraftFranja = 'DIA' | 'NOCHE' | 'SEMANA';

export const WHISPER_DRAFT_PREFIX = 'beshy:whisper-draft:v1:';
export const WHISPER_DRAFT_MAX_AGE_MS = 48 * 60 * 60 * 1000;
export const WHISPER_DRAFT_SAVE_DELAY_MS = 500;
export const GUEST_DRAFT_OWNER = 'guest';
/** Far above any whisper: only guards against a corrupted or hostile value filling memory. */
const MAX_DRAFT_TEXT_LENGTH = 10_000;
const MAX_DRAFT_ANSWER_LINES = 20;

export interface WhisperDraftContent {
  readonly text: string;
  readonly answers: GuidedAnswers;
}

export interface WhisperDraft extends WhisperDraftContent {
  readonly savedAt: number;
}

export const EMPTY_WHISPER_DRAFT: WhisperDraftContent = { text: '', answers: {} };

const draftSchema = z.object({
  text: z.string().max(MAX_DRAFT_TEXT_LENGTH),
  answers: z.record(z.array(z.string().max(MAX_DRAFT_TEXT_LENGTH)).max(MAX_DRAFT_ANSWER_LINES)),
  savedAt: z.number().finite(),
});

interface WhisperDraftKeyInput {
  readonly owner: string;
  readonly franja: WhisperDraftFranja;
  /** Local calendar day, `YYYY-MM-DD`. */
  readonly day: string;
}

export function whisperDraftKey({ owner, franja, day }: WhisperDraftKeyInput): string {
  return `${WHISPER_DRAFT_PREFIX}${owner}:${franja}:${day}`;
}

export function isDraftEmpty({ text, answers }: WhisperDraftContent): boolean {
  if (text.trim().length > 0) return false;
  return Object.values(answers).every((lines) => lines.every((line) => line.trim().length === 0));
}

/** Stable form of the content, used to tell whether anything changed since the last save. */
export function serializeDraftContent({ text, answers }: WhisperDraftContent): string {
  const sortedAnswers = Object.keys(answers)
    .sort()
    .map((questionId) => [questionId, answers[questionId]]);
  return JSON.stringify({ text, answers: sortedAnswers });
}

export function isDraftExpired(savedAt: number, now: number): boolean {
  return now - savedAt > WHISPER_DRAFT_MAX_AGE_MS;
}

export function parseWhisperDraft(raw: string | null, now: number): WhisperDraft | null {
  if (!raw) return null;
  try {
    const parsed = draftSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || isDraftExpired(parsed.data.savedAt, now)) return null;
    const draft: WhisperDraft = parsed.data;
    return isDraftEmpty(draft) ? null : draft;
  } catch {
    return null;
  }
}

export function removeWhisperDraft(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Storage blocked: nothing was stored either.
  }
}

/** Reads the draft for `key`, dropping it from storage when it is expired or unreadable. */
export function readWhisperDraft(key: string, now: number): WhisperDraft | null {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    return null;
  }
  const draft = parseWhisperDraft(raw, now);
  if (!draft && raw !== null) removeWhisperDraft(key);
  return draft;
}

/** Saves the content under `key`; an empty form removes the draft instead. */
export function saveWhisperDraft(key: string, content: WhisperDraftContent, now: number): void {
  if (isDraftEmpty(content)) {
    removeWhisperDraft(key);
    return;
  }
  const draft: WhisperDraft = { text: content.text, answers: content.answers, savedAt: now };
  try {
    window.localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Quota or private mode: the draft is a safety net, the form keeps working without it.
  }
}

function listDraftKeys(): string[] {
  try {
    const keys: string[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key?.startsWith(WHISPER_DRAFT_PREFIX)) keys.push(key);
    }
    return keys;
  } catch {
    return [];
  }
}

export function purgeExpiredWhisperDrafts(now: number): void {
  for (const key of listDraftKeys()) readWhisperDraft(key, now);
}

/** Removes every whisper draft on this device (for example right before signing out). */
export function clearWhisperDrafts(): void {
  for (const key of listDraftKeys()) removeWhisperDraft(key);
}
