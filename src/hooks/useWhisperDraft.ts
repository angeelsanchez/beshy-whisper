'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getTodayDate } from '@/utils/date-helpers';
import {
  EMPTY_WHISPER_DRAFT,
  WHISPER_DRAFT_SAVE_DELAY_MS,
  isDraftEmpty,
  purgeExpiredWhisperDrafts,
  readWhisperDraft,
  removeWhisperDraft,
  saveWhisperDraft,
  serializeDraftContent,
  whisperDraftKey,
  type WhisperDraftContent,
  type WhisperDraftFranja,
} from '@/lib/whisper-draft';

interface UseWhisperDraftOptions {
  /** User id, `GUEST_DRAFT_OWNER`, or `null` while the session is still loading. */
  readonly owner: string | null;
  readonly franja: WhisperDraftFranja;
  readonly content: WhisperDraftContent;
  readonly onRestore: (draft: WhisperDraftContent) => void;
}

export interface UseWhisperDraftResult {
  /** `true` after a draft was put back into the form, until it is published or discarded. */
  readonly recovered: boolean;
  /** Forgets the stored draft (after publishing or when the person discards it). */
  readonly clear: () => void;
}

const EMPTY_SERIALIZED = serializeDraftContent(EMPTY_WHISPER_DRAFT);
/** Never equal to a real serialization: forces the next save. */
const UNSAVED = '';

/**
 * Keeps what the person is writing in localStorage so a lost session, a failed request
 * or a closed tab never costs them the text. Saves ~500 ms after the last change and
 * flushes immediately when the page is hidden or the form unmounts.
 */
export function useWhisperDraft({ owner, franja, content, onRestore }: UseWhisperDraftOptions): UseWhisperDraftResult {
  const [recovered, setRecovered] = useState(false);
  const key = owner ? whisperDraftKey({ owner, franja, day: getTodayDate() }) : null;
  const serialized = serializeDraftContent(content);

  const keyRef = useRef(key);
  const contentRef = useRef(content);
  const onRestoreRef = useRef(onRestore);
  const lastSavedRef = useRef(EMPTY_SERIALIZED);
  const previousKeyRef = useRef<string | null>(null);
  keyRef.current = key;
  contentRef.current = content;
  onRestoreRef.current = onRestore;

  const persist = useCallback((targetKey: string): void => {
    saveWhisperDraft(targetKey, contentRef.current, Date.now());
    lastSavedRef.current = serializeDraftContent(contentRef.current);
  }, []);

  useEffect(() => {
    purgeExpiredWhisperDrafts(Date.now());
  }, []);

  useEffect(() => {
    if (!key) return;
    const previousKey = previousKeyRef.current;
    previousKeyRef.current = key;

    // Switching franja mid-text (Diaria → Semanal, or 18:00) moves the text with the form.
    if (!isDraftEmpty(contentRef.current)) {
      if (previousKey && previousKey !== key) removeWhisperDraft(previousKey);
      lastSavedRef.current = UNSAVED;
      return;
    }

    const draft = readWhisperDraft(key, Date.now());
    if (!draft) {
      lastSavedRef.current = EMPTY_SERIALIZED;
      return;
    }
    const restored: WhisperDraftContent = { text: draft.text, answers: draft.answers };
    lastSavedRef.current = serializeDraftContent(restored);
    onRestoreRef.current(restored);
    setRecovered(true);
  }, [key]);

  useEffect(() => {
    if (!key || serialized === lastSavedRef.current) return;
    const timer = setTimeout(() => persist(key), WHISPER_DRAFT_SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [key, serialized, persist]);

  useEffect(() => {
    const flush = (): void => {
      const currentKey = keyRef.current;
      if (!currentKey || serializeDraftContent(contentRef.current) === lastSavedRef.current) return;
      persist(currentKey);
    };
    const flushWhenHidden = (): void => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flushWhenHidden);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flushWhenHidden);
      flush();
    };
  }, [persist]);

  const clear = useCallback((): void => {
    if (keyRef.current) removeWhisperDraft(keyRef.current);
    lastSavedRef.current = EMPTY_SERIALIZED;
    setRecovered(false);
  }, []);

  return { recovered, clear };
}
