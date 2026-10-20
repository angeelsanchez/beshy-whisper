import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockFrom } = vi.hoisted(() => ({ mockFrom: vi.fn() }));

vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: mockFrom } }));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

import { getUserGuidedQuestions, replaceUserGuidedQuestions } from '../guided-questions';

function selectBuilder(result: { data: unknown; error: unknown }) {
  const builder: Record<string, ReturnType<typeof vi.fn>> = {};
  builder.select = vi.fn().mockReturnValue(builder);
  builder.eq = vi.fn().mockReturnValue(builder);
  builder.order = vi.fn().mockResolvedValue(result);
  return builder;
}

function writeBuilder(upsertResult: { error: unknown }, deleteResult: { error: unknown }) {
  const gte = vi.fn().mockResolvedValue(deleteResult);
  const deleteChain = { eq: vi.fn() };
  deleteChain.eq.mockReturnValue({ eq: vi.fn().mockReturnValue({ gte }) });
  const builder = {
    upsert: vi.fn().mockResolvedValue(upsertResult),
    delete: vi.fn().mockReturnValue(deleteChain),
  };
  return { builder, gte };
}

describe('getUserGuidedQuestions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('splits rows by franja keeping position order', async () => {
    mockFrom.mockReturnValue(
      selectBuilder({
        data: [
          { franja: 'DIA', prompt: 'Uno', lines: 1 },
          { franja: 'NOCHE', prompt: 'Dos', lines: 3 },
          { franja: 'DIA', prompt: 'Tres', lines: 2 },
        ],
        error: null,
      }),
    );
    expect(await getUserGuidedQuestions('u1')).toEqual({
      DIA: [
        { prompt: 'Uno', lines: 1 },
        { prompt: 'Tres', lines: 2 },
      ],
      NOCHE: [{ prompt: 'Dos', lines: 3 }],
    });
  });

  it('returns empty lists when the user has no rows', async () => {
    mockFrom.mockReturnValue(selectBuilder({ data: [], error: null }));
    expect(await getUserGuidedQuestions('u1')).toEqual({ DIA: [], NOCHE: [] });
    mockFrom.mockReturnValue(selectBuilder({ data: null, error: null }));
    expect(await getUserGuidedQuestions('u1')).toEqual({ DIA: [], NOCHE: [] });
  });

  it('returns null on a database error', async () => {
    mockFrom.mockReturnValue(selectBuilder({ data: null, error: { message: 'boom' } }));
    expect(await getUserGuidedQuestions('u1')).toBeNull();
  });
});

describe('replaceUserGuidedQuestions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('upserts by position and prunes the surplus', async () => {
    const { builder, gte } = writeBuilder({ error: null }, { error: null });
    mockFrom.mockReturnValue(builder);

    const ok = await replaceUserGuidedQuestions({
      userId: 'u1',
      franja: 'DIA',
      questions: [
        { prompt: 'A', lines: 1 },
        { prompt: 'B', lines: 3 },
      ],
    });

    expect(ok).toBe(true);
    const [rows, options] = builder.upsert.mock.calls[0];
    expect(rows).toEqual([
      expect.objectContaining({ user_id: 'u1', franja: 'DIA', position: 0, prompt: 'A', lines: 1 }),
      expect.objectContaining({ user_id: 'u1', franja: 'DIA', position: 1, prompt: 'B', lines: 3 }),
    ]);
    expect(options).toEqual({ onConflict: 'user_id,franja,position' });
    expect(gte).toHaveBeenCalledWith('position', 2);
  });

  it('only deletes when restoring the defaults', async () => {
    const { builder, gte } = writeBuilder({ error: null }, { error: null });
    mockFrom.mockReturnValue(builder);

    expect(await replaceUserGuidedQuestions({ userId: 'u1', franja: 'NOCHE', questions: [] })).toBe(true);
    expect(builder.upsert).not.toHaveBeenCalled();
    expect(gte).toHaveBeenCalledWith('position', 0);
  });

  it('fails without pruning when the upsert fails', async () => {
    const { builder } = writeBuilder({ error: { message: 'boom' } }, { error: null });
    mockFrom.mockReturnValue(builder);

    const ok = await replaceUserGuidedQuestions({
      userId: 'u1',
      franja: 'DIA',
      questions: [{ prompt: 'A', lines: 1 }],
    });
    expect(ok).toBe(false);
    expect(builder.delete).not.toHaveBeenCalled();
  });

  it('fails when pruning fails', async () => {
    const { builder } = writeBuilder({ error: null }, { error: { message: 'boom' } });
    mockFrom.mockReturnValue(builder);
    expect(await replaceUserGuidedQuestions({ userId: 'u1', franja: 'DIA', questions: [] })).toBe(false);
  });
});
