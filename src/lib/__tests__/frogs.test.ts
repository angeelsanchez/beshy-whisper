import { describe, it, expect } from 'vitest';
import { FROG_BARRIERS, FROG_TEMPLATES } from '@/data/frog-templates';
import { MAX_WHISPER_LENGTH } from '@/lib/constants';
import {
  addDays,
  applyFrogAction,
  buildFrogNudgeCopy,
  buildFrogWhisperText,
  buildStepTree,
  canWriteFeeling,
  computeChildDepth,
  computeWeeklyReview,
  countSteps,
  getFrogFeatures,
  getWeekRange,
  isMorningNudgeTime,
  isSunday,
  isValidDateString,
  isWithinNudgeWindow,
  mapFrogRow,
  parseTimeToMinutes,
  shouldNudgeForFrog,
  toPartnerView,
  MAX_FROG_STEP_DEPTH,
  PARTNER_STATUS_LABELS,
  type FrogRow,
  type FrogStepRow,
} from '@/lib/frogs';

const NOW = '2026-10-20T08:00:00.000Z';

const frogRow: FrogRow = {
  id: 'f1',
  user_id: 'u1',
  frog_date: '2026-10-20',
  title: 'Declaración de la renta',
  first_step: 'Abre la web de Hacienda',
  barrier: 'enorme',
  status: 'pending',
  first_step_done_at: null,
  done_at: null,
  feeling: null,
  created_at: NOW,
};

function step(id: string, parent: string | null, depth: number, position: number): FrogStepRow {
  return { id, frog_id: 'f1', parent_id: parent, depth, text: `paso ${id}`, done: id === 'b', position };
}

describe('frog templates', () => {
  it('has a template with suggestions for every barrier', () => {
    for (const barrier of FROG_BARRIERS) {
      expect(FROG_TEMPLATES[barrier].barrier).toBe(barrier);
      expect(FROG_TEMPLATES[barrier].firstSteps.length).toBeGreaterThan(0);
      expect(FROG_TEMPLATES[barrier].steps.length).toBeGreaterThan(0);
    }
  });
});

describe('getFrogFeatures', () => {
  it('gives Base nothing beyond the daily frog', () => {
    expect(Object.values(getFrogFeatures('free')).every((v) => v === false)).toBe(true);
  });

  it('gives Plus branching, templates, reminder and history but not share/review', () => {
    expect(getFrogFeatures('plus')).toEqual({
      branching: true, templates: true, reminder: true, history: true, share: false, review: false,
    });
  });

  it('gives Pro everything', () => {
    expect(Object.values(getFrogFeatures('pro')).every((v) => v === true)).toBe(true);
  });
});

describe('buildStepTree / mapFrogRow / countSteps', () => {
  it('nests steps by parent and orders by position', () => {
    const tree = buildStepTree([step('c', 'a', 2, 2), step('a', null, 1, 1), step('b', null, 1, 0)]);
    expect(tree.map((s) => s.id)).toEqual(['b', 'a']);
    expect(tree[1].children.map((s) => s.id)).toEqual(['c']);
    expect(countSteps(tree)).toEqual({ total: 3, done: 1 });
  });

  it('maps a row to the API shape with and without steps', () => {
    expect(mapFrogRow(frogRow)).toMatchObject({ id: 'f1', date: '2026-10-20', firstStep: 'Abre la web de Hacienda', steps: [] });
    expect(mapFrogRow(frogRow, [step('a', null, 1, 0)]).steps).toHaveLength(1);
  });
});

describe('computeChildDepth', () => {
  it('starts at depth 1 and refuses beyond the max', () => {
    expect(computeChildDepth(null)).toEqual({ ok: true, depth: 1 });
    expect(computeChildDepth(MAX_FROG_STEP_DEPTH - 1)).toEqual({ ok: true, depth: MAX_FROG_STEP_DEPTH });
    expect(computeChildDepth(MAX_FROG_STEP_DEPTH)).toEqual({ ok: false });
  });
});

describe('applyFrogAction', () => {
  const pending = { status: 'pending' as const, firstStepDoneAt: null };
  const firstStep = { status: 'first_step' as const, firstStepDoneAt: '2026-10-20T07:00:00.000Z' };
  const done = { status: 'done' as const, firstStepDoneAt: '2026-10-20T07:00:00.000Z' };

  it('marks the first step from pending only', () => {
    expect(applyFrogAction(pending, 'first_step_done', NOW)).toEqual({ status: 'first_step', first_step_done_at: NOW, done_at: null });
    expect(applyFrogAction(firstStep, 'first_step_done', NOW)).toBeNull();
  });

  it('undoes the first step only from first_step', () => {
    expect(applyFrogAction(firstStep, 'undo_first_step', NOW)).toEqual({ status: 'pending', first_step_done_at: null, done_at: null });
    expect(applyFrogAction(done, 'undo_first_step', NOW)).toBeNull();
  });

  it('finishes from pending (filling the first step) or first_step, never twice', () => {
    expect(applyFrogAction(pending, 'done', NOW)).toEqual({ status: 'done', first_step_done_at: NOW, done_at: NOW });
    expect(applyFrogAction(firstStep, 'done', NOW)).toEqual({ status: 'done', first_step_done_at: firstStep.firstStepDoneAt, done_at: NOW });
    expect(applyFrogAction(done, 'done', NOW)).toBeNull();
  });

  it('reopens only a done frog, keeping or filling the first step time', () => {
    expect(applyFrogAction(done, 'reopen', NOW)).toEqual({ status: 'first_step', first_step_done_at: done.firstStepDoneAt, done_at: null });
    expect(applyFrogAction({ status: 'done', firstStepDoneAt: null }, 'reopen', NOW)?.first_step_done_at).toBe(NOW);
    expect(applyFrogAction(pending, 'reopen', NOW)).toBeNull();
  });

  it('allows the feeling only when done', () => {
    expect(canWriteFeeling('done')).toBe(true);
    expect(canWriteFeeling('first_step')).toBe(false);
  });
});

describe('nudge time helpers', () => {
  it('parses HH:MM and rejects garbage', () => {
    expect(parseTimeToMinutes('08:30')).toBe(510);
    expect(parseTimeToMinutes('24:00')).toBeNull();
    expect(parseTimeToMinutes('8:30')).toBeNull();
  });

  it('accepts only morning times', () => {
    expect(isMorningNudgeTime('05:00')).toBe(true);
    expect(isMorningNudgeTime('12:59')).toBe(true);
    expect(isMorningNudgeTime('04:59')).toBe(false);
    expect(isMorningNudgeTime('13:00')).toBe(false);
    expect(isMorningNudgeTime('nope')).toBe(false);
  });

  it('matches the half-open send window', () => {
    expect(isWithinNudgeWindow('08:00', 480)).toBe(true);
    expect(isWithinNudgeWindow('08:00', 509)).toBe(true);
    expect(isWithinNudgeWindow('08:00', 510)).toBe(false);
    expect(isWithinNudgeWindow('08:00', 479)).toBe(false);
    expect(isWithinNudgeWindow('bad', 480)).toBe(false);
  });

  it('builds calm copy with or without a frog', () => {
    expect(buildFrogNudgeCopy('Abre el documento')).toEqual({ title: 'Tu sapo de hoy', body: 'Abre el documento (2 min)' });
    expect(buildFrogNudgeCopy(null).title).toBe('¿Cuál es tu sapo hoy?');
  });

  it('nudges only without a frog or with a pending one', () => {
    expect(shouldNudgeForFrog(null)).toBe(true);
    expect(shouldNudgeForFrog({ status: 'pending' })).toBe(true);
    expect(shouldNudgeForFrog({ status: 'first_step' })).toBe(false);
  });
});

describe('date helpers', () => {
  it('validates real calendar dates', () => {
    expect(isValidDateString('2026-10-20')).toBe(true);
    expect(isValidDateString('2026-02-30')).toBe(false);
    expect(isValidDateString('2026-13-01')).toBe(false);
    expect(isValidDateString('20-10-2026')).toBe(false);
  });

  it('adds days across months', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
    expect(addDays('2026-10-01', -1)).toBe('2026-09-30');
  });

  it('computes Monday–Sunday weeks', () => {
    expect(getWeekRange('2026-10-20')).toEqual({ start: '2026-10-19', end: '2026-10-25' });
    expect(getWeekRange('2026-10-25')).toEqual({ start: '2026-10-19', end: '2026-10-25' });
    expect(getWeekRange('2026-10-19')).toEqual({ start: '2026-10-19', end: '2026-10-25' });
    expect(isSunday('2026-10-25')).toBe(true);
    expect(isSunday('2026-10-20')).toBe(false);
  });
});

describe('computeWeeklyReview', () => {
  const range = { start: '2026-10-19', end: '2026-10-25' };
  const base = { ...frogRow };

  it('summarises eaten frogs, top barrier and the fastest first step', () => {
    const review = computeWeeklyReview(
      [
        { ...base, frog_date: '2026-10-19', barrier: 'miedo', status: 'done', first_step: 'lento', first_step_done_at: '2026-10-19T08:00:00Z', done_at: '2026-10-19T12:00:00Z' },
        { ...base, frog_date: '2026-10-20', barrier: 'miedo', status: 'done', first_step: 'rápido', title: 'B', first_step_done_at: '2026-10-20T08:00:00Z', done_at: '2026-10-20T08:30:00Z' },
        { ...base, frog_date: '2026-10-21', barrier: 'enorme', status: 'first_step' },
        { ...base, frog_date: '2026-10-22', barrier: null, status: 'pending' },
        { ...base, frog_date: '2026-10-23', status: 'done', first_step_done_at: null, done_at: '2026-10-23T08:00:00Z' },
        { ...base, frog_date: '2026-10-24', barrier: null, status: 'done', first_step: 'muy lento', first_step_done_at: '2026-10-24T08:00:00Z', done_at: '2026-10-24T20:00:00Z' },
        { ...base, frog_date: '2026-10-26', status: 'done' },
      ],
      range
    );
    expect(review).toEqual({
      weekStart: '2026-10-19',
      weekEnd: '2026-10-25',
      named: 6,
      firstSteps: 5,
      eaten: 4,
      topBarrier: { barrier: 'miedo', label: 'Me da miedo hacerlo mal', count: 2 },
      bestFirstStep: { text: 'rápido', frogTitle: 'B' },
    });
  });

  it('ignores done frogs without timestamps for the best first step', () => {
    const review = computeWeeklyReview([{ ...base, status: 'done', done_at: null, first_step_done_at: NOW }], range);
    expect(review.bestFirstStep).toBeNull();
  });

  it('returns empty highlights for an empty week', () => {
    expect(computeWeeklyReview([], range)).toMatchObject({ named: 0, topBarrier: null, bestFirstStep: null });
  });
});

describe('toPartnerView', () => {
  it('shows only status unless content is shared', () => {
    expect(toPartnerView(null, true)).toEqual({ status: 'none', title: null });
    expect(toPartnerView({ status: 'done', title: 'Secreto' }, false)).toEqual({ status: 'done', title: null });
    expect(toPartnerView({ status: 'done', title: 'Secreto' }, true)).toEqual({ status: 'done', title: 'Secreto' });
    expect(PARTNER_STATUS_LABELS.none).toBe('Sin sapo hoy');
  });
});

describe('buildFrogWhisperText', () => {
  it('composes and truncates to the whisper limit', () => {
    expect(buildFrogWhisperText(' Llamar ', ' Aliviado ')).toBe('Hoy me comí el sapo: Llamar. Aliviado');
    const long = buildFrogWhisperText('x'.repeat(200), 'y'.repeat(200));
    expect(long).toHaveLength(MAX_WHISPER_LENGTH);
    expect(long.endsWith('…')).toBe(true);
  });
});
