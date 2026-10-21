import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useWhisperDraft } from '@/hooks/useWhisperDraft';
import {
  WHISPER_DRAFT_MAX_AGE_MS,
  WHISPER_DRAFT_SAVE_DELAY_MS,
  whisperDraftKey,
  type WhisperDraftContent,
  type WhisperDraftFranja,
} from '@/lib/whisper-draft';

const NOW = new Date('2026-10-21T10:00:00');
const DAY = '2026-10-21';
const DIA_KEY = whisperDraftKey({ owner: 'u1', franja: 'DIA', day: DAY });
const SEMANA_KEY = whisperDraftKey({ owner: 'u1', franja: 'SEMANA', day: DAY });
const EMPTY: WhisperDraftContent = { text: '', answers: {} };

interface Props {
  owner: string | null;
  franja: WhisperDraftFranja;
  content: WhisperDraftContent;
}

function setup(initial: Props) {
  const onRestore = vi.fn();
  const hook = renderHook((props: Props) => useWhisperDraft({ ...props, onRestore }), { initialProps: initial });
  return { ...hook, onRestore };
}

function stored(key: string): unknown {
  const raw = window.localStorage.getItem(key);
  return raw ? JSON.parse(raw) : null;
}

describe('useWhisperDraft', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it('saves 500 ms after the last change', () => {
    const { rerender } = setup({ owner: 'u1', franja: 'DIA', content: EMPTY });
    rerender({ owner: 'u1', franja: 'DIA', content: { text: 'Hola', answers: {} } });
    act(() => vi.advanceTimersByTime(WHISPER_DRAFT_SAVE_DELAY_MS - 1));
    expect(stored(DIA_KEY)).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(stored(DIA_KEY)).toEqual({ text: 'Hola', answers: {}, savedAt: NOW.getTime() + WHISPER_DRAFT_SAVE_DELAY_MS });
  });

  it('waits for the owner before reading or saving', () => {
    window.localStorage.setItem(DIA_KEY, JSON.stringify({ text: 'Antes', answers: {}, savedAt: NOW.getTime() }));
    const { rerender, onRestore, result } = setup({ owner: null, franja: 'DIA', content: EMPTY });
    expect(onRestore).not.toHaveBeenCalled();
    rerender({ owner: null, franja: 'DIA', content: { text: 'x', answers: {} } });
    act(() => vi.advanceTimersByTime(WHISPER_DRAFT_SAVE_DELAY_MS));
    expect(result.current.recovered).toBe(false);
  });

  it('restores a draft into an empty form and flags it as recovered', () => {
    const draft = { text: 'Antes', answers: { intent: ['Leer'] } };
    window.localStorage.setItem(DIA_KEY, JSON.stringify({ ...draft, savedAt: NOW.getTime() - 1000 }));
    const { onRestore, result } = setup({ owner: 'u1', franja: 'DIA', content: EMPTY });
    expect(onRestore).toHaveBeenCalledWith(draft);
    expect(result.current.recovered).toBe(true);
  });

  it('ignores drafts older than 48 hours', () => {
    window.localStorage.setItem(
      DIA_KEY,
      JSON.stringify({ text: 'Viejo', answers: {}, savedAt: NOW.getTime() - WHISPER_DRAFT_MAX_AGE_MS - 1 }),
    );
    const { onRestore, result } = setup({ owner: 'u1', franja: 'DIA', content: EMPTY });
    expect(onRestore).not.toHaveBeenCalled();
    expect(result.current.recovered).toBe(false);
    expect(window.localStorage.getItem(DIA_KEY)).toBeNull();
  });

  it('does not rewrite a restored draft that did not change', () => {
    const savedAt = NOW.getTime() - 1000;
    window.localStorage.setItem(DIA_KEY, JSON.stringify({ text: 'Antes', answers: {}, savedAt }));
    const { rerender } = setup({ owner: 'u1', franja: 'DIA', content: EMPTY });
    rerender({ owner: 'u1', franja: 'DIA', content: { text: 'Antes', answers: {} } });
    act(() => vi.advanceTimersByTime(WHISPER_DRAFT_SAVE_DELAY_MS));
    expect(stored(DIA_KEY)).toEqual({ text: 'Antes', answers: {}, savedAt });
  });

  it('moves the text with the form when the franja changes mid-writing', () => {
    const typed = { text: 'Semana larga', answers: {} };
    const { rerender } = setup({ owner: 'u1', franja: 'DIA', content: EMPTY });
    rerender({ owner: 'u1', franja: 'DIA', content: typed });
    act(() => vi.advanceTimersByTime(WHISPER_DRAFT_SAVE_DELAY_MS));
    rerender({ owner: 'u1', franja: 'SEMANA', content: typed });
    act(() => vi.advanceTimersByTime(WHISPER_DRAFT_SAVE_DELAY_MS));
    expect(stored(DIA_KEY)).toBeNull();
    expect(stored(SEMANA_KEY)).toEqual(expect.objectContaining({ text: 'Semana larga' }));
  });

  it('clear() forgets the draft and the recovered flag', () => {
    window.localStorage.setItem(DIA_KEY, JSON.stringify({ text: 'Antes', answers: {}, savedAt: NOW.getTime() }));
    const { result, rerender } = setup({ owner: 'u1', franja: 'DIA', content: EMPTY });
    rerender({ owner: 'u1', franja: 'DIA', content: { text: 'Antes', answers: {} } });
    act(() => result.current.clear());
    rerender({ owner: 'u1', franja: 'DIA', content: EMPTY });
    act(() => vi.advanceTimersByTime(WHISPER_DRAFT_SAVE_DELAY_MS));
    expect(result.current.recovered).toBe(false);
    expect(window.localStorage.getItem(DIA_KEY)).toBeNull();
  });

  it('flushes pending text when the page is hidden', () => {
    const { rerender } = setup({ owner: 'u1', franja: 'DIA', content: EMPTY });
    rerender({ owner: 'u1', franja: 'DIA', content: { text: 'Casi', answers: {} } });
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(stored(DIA_KEY)).toEqual(expect.objectContaining({ text: 'Casi' }));
    visibility.mockRestore();
  });

  it('ignores visibility changes while the page stays visible', () => {
    const { rerender } = setup({ owner: 'u1', franja: 'DIA', content: EMPTY });
    rerender({ owner: 'u1', franja: 'DIA', content: { text: 'Casi', answers: {} } });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(stored(DIA_KEY)).toBeNull();
  });

  it('flushes on pagehide and on unmount, but not when nothing changed', () => {
    const { rerender, unmount } = setup({ owner: 'u1', franja: 'DIA', content: EMPTY });
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(stored(DIA_KEY)).toBeNull();

    rerender({ owner: 'u1', franja: 'DIA', content: { text: 'Uno', answers: {} } });
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(stored(DIA_KEY)).toEqual(expect.objectContaining({ text: 'Uno' }));

    rerender({ owner: 'u1', franja: 'DIA', content: { text: 'Dos', answers: {} } });
    unmount();
    expect(stored(DIA_KEY)).toEqual(expect.objectContaining({ text: 'Dos' }));
  });

  it('does not flush on unmount before the owner is known', () => {
    const { rerender, unmount } = setup({ owner: null, franja: 'DIA', content: EMPTY });
    rerender({ owner: null, franja: 'DIA', content: { text: 'x', answers: {} } });
    unmount();
    expect(window.localStorage.length).toBe(0);
  });

  it('purges expired drafts of other franjas on mount', () => {
    const oldKey = whisperDraftKey({ owner: 'u1', franja: 'NOCHE', day: '2026-10-18' });
    window.localStorage.setItem(
      oldKey,
      JSON.stringify({ text: 'Viejo', answers: {}, savedAt: NOW.getTime() - WHISPER_DRAFT_MAX_AGE_MS - 1 }),
    );
    setup({ owner: 'u1', franja: 'DIA', content: EMPTY });
    expect(window.localStorage.getItem(oldKey)).toBeNull();
  });
});
