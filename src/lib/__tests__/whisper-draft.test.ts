import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  EMPTY_WHISPER_DRAFT,
  WHISPER_DRAFT_MAX_AGE_MS,
  clearWhisperDrafts,
  isDraftEmpty,
  isDraftExpired,
  parseWhisperDraft,
  purgeExpiredWhisperDrafts,
  readWhisperDraft,
  removeWhisperDraft,
  saveWhisperDraft,
  serializeDraftContent,
  whisperDraftKey,
} from '../whisper-draft';

const NOW = 1_800_000_000_000;
const KEY = whisperDraftKey({ owner: 'u1', franja: 'DIA', day: '2026-10-21' });
const CONTENT = { text: 'Hoy quiero', answers: {} };

function blockStorage(): void {
  for (const method of ['getItem', 'setItem', 'removeItem', 'key'] as const) {
    vi.spyOn(Storage.prototype, method).mockImplementation(() => {
      throw new Error('blocked');
    });
  }
}

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('whisperDraftKey', () => {
  it('scopes drafts by owner, franja and day', () => {
    expect(KEY).toBe('beshy:whisper-draft:v1:u1:DIA:2026-10-21');
  });
});

describe('isDraftEmpty', () => {
  it('treats whitespace-only text and answers as empty', () => {
    expect(isDraftEmpty(EMPTY_WHISPER_DRAFT)).toBe(true);
    expect(isDraftEmpty({ text: '   ', answers: { gratitude: ['', ' '] } })).toBe(true);
  });

  it('detects text or any filled answer', () => {
    expect(isDraftEmpty(CONTENT)).toBe(false);
    expect(isDraftEmpty({ text: '', answers: { gratitude: ['', 'El café'] } })).toBe(false);
  });
});

describe('serializeDraftContent', () => {
  it('does not depend on answer order', () => {
    const a = serializeDraftContent({ text: 'x', answers: { b: ['1'], a: ['2'] } });
    const b = serializeDraftContent({ text: 'x', answers: { a: ['2'], b: ['1'] } });
    expect(a).toBe(b);
    expect(a).not.toBe(serializeDraftContent({ text: 'y', answers: { a: ['2'], b: ['1'] } }));
  });
});

describe('expiry', () => {
  it('expires drafts older than 48 hours', () => {
    expect(isDraftExpired(NOW - WHISPER_DRAFT_MAX_AGE_MS, NOW)).toBe(false);
    expect(isDraftExpired(NOW - WHISPER_DRAFT_MAX_AGE_MS - 1, NOW)).toBe(true);
  });
});

describe('parseWhisperDraft', () => {
  it('returns a valid recent draft', () => {
    const raw = JSON.stringify({ ...CONTENT, savedAt: NOW });
    expect(parseWhisperDraft(raw, NOW)).toEqual({ ...CONTENT, savedAt: NOW });
  });

  it('rejects missing, malformed, invalid, expired and empty drafts', () => {
    expect(parseWhisperDraft(null, NOW)).toBeNull();
    expect(parseWhisperDraft('{oops', NOW)).toBeNull();
    expect(parseWhisperDraft(JSON.stringify({ text: 3, answers: {}, savedAt: NOW }), NOW)).toBeNull();
    expect(parseWhisperDraft(JSON.stringify({ ...CONTENT, savedAt: NOW - WHISPER_DRAFT_MAX_AGE_MS - 1 }), NOW)).toBeNull();
    expect(parseWhisperDraft(JSON.stringify({ text: ' ', answers: {}, savedAt: NOW }), NOW)).toBeNull();
  });
});

describe('storage', () => {
  it('saves and reads a draft', () => {
    saveWhisperDraft(KEY, { text: 'Hola', answers: { intent: ['Leer'] } }, NOW);
    expect(readWhisperDraft(KEY, NOW)).toEqual({ text: 'Hola', answers: { intent: ['Leer'] }, savedAt: NOW });
  });

  it('removes the draft when the form is emptied', () => {
    saveWhisperDraft(KEY, CONTENT, NOW);
    saveWhisperDraft(KEY, EMPTY_WHISPER_DRAFT, NOW);
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it('drops expired or corrupted drafts when reading', () => {
    window.localStorage.setItem(KEY, 'garbage');
    expect(readWhisperDraft(KEY, NOW)).toBeNull();
    expect(window.localStorage.getItem(KEY)).toBeNull();
    expect(readWhisperDraft(KEY, NOW)).toBeNull();
  });

  it('removes a single draft', () => {
    saveWhisperDraft(KEY, CONTENT, NOW);
    removeWhisperDraft(KEY);
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it('purges only expired drafts and leaves other keys alone', () => {
    const fresh = whisperDraftKey({ owner: 'u1', franja: 'NOCHE', day: '2026-10-21' });
    saveWhisperDraft(KEY, CONTENT, NOW - WHISPER_DRAFT_MAX_AGE_MS - 1);
    saveWhisperDraft(fresh, CONTENT, NOW);
    window.localStorage.setItem('beshy-guided-mode', 'on');
    purgeExpiredWhisperDrafts(NOW);
    expect(window.localStorage.getItem(KEY)).toBeNull();
    expect(window.localStorage.getItem(fresh)).not.toBeNull();
    expect(window.localStorage.getItem('beshy-guided-mode')).toBe('on');
  });

  it('clears every draft on the device', () => {
    saveWhisperDraft(KEY, CONTENT, NOW);
    saveWhisperDraft(whisperDraftKey({ owner: 'guest', franja: 'SEMANA', day: '2026-10-20' }), CONTENT, NOW);
    window.localStorage.setItem('other', 'kept');
    clearWhisperDrafts();
    expect(window.localStorage.length).toBe(1);
    expect(window.localStorage.getItem('other')).toBe('kept');
  });

  it('never throws when storage is blocked', () => {
    saveWhisperDraft(KEY, CONTENT, NOW);
    blockStorage();
    expect(() => saveWhisperDraft(KEY, CONTENT, NOW)).not.toThrow();
    expect(() => removeWhisperDraft(KEY)).not.toThrow();
    expect(readWhisperDraft(KEY, NOW)).toBeNull();
    expect(() => clearWhisperDrafts()).not.toThrow();
  });

  it('skips empty slots while listing keys', () => {
    saveWhisperDraft(KEY, CONTENT, NOW);
    vi.spyOn(Storage.prototype, 'key').mockReturnValue(null);
    clearWhisperDrafts();
    vi.restoreAllMocks();
    expect(window.localStorage.getItem(KEY)).not.toBeNull();
  });
});
