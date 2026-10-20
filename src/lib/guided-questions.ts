import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import {
  NO_CUSTOM_GUIDED_QUESTIONS,
  parseCustomGuidedQuestions,
  type CustomGuidedQuestion,
  type CustomGuidedQuestions,
  type GuidedFranja,
} from '@/lib/guided-entry';

const TABLE = 'user_guided_questions';

interface GuidedQuestionRow {
  readonly franja: GuidedFranja;
  readonly prompt: string;
  readonly lines: number;
}

export async function getUserGuidedQuestions(userId: string): Promise<CustomGuidedQuestions | null> {
  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .select('franja, prompt, lines')
    .eq('user_id', userId)
    .order('position', { ascending: true });

  if (error) {
    logger.error('Error fetching guided questions', { detail: error.message });
    return null;
  }

  const rows = (data ?? []) as GuidedQuestionRow[];
  if (rows.length === 0) return NO_CUSTOM_GUIDED_QUESTIONS;
  const byFranja = (franja: GuidedFranja): CustomGuidedQuestion[] =>
    rows.filter((row) => row.franja === franja).map(({ prompt, lines }) => ({ prompt, lines }));
  return parseCustomGuidedQuestions({ DIA: byFranja('DIA'), NOCHE: byFranja('NOCHE') });
}

interface ReplaceInput {
  readonly userId: string;
  readonly franja: GuidedFranja;
  readonly questions: readonly CustomGuidedQuestion[];
}

/**
 * Upserts first and deletes the surplus positions afterwards, so a failure
 * halfway never leaves the user without questions for that franja.
 */
export async function replaceUserGuidedQuestions({ userId, franja, questions }: ReplaceInput): Promise<boolean> {
  if (questions.length > 0) {
    const now = new Date().toISOString();
    const { error } = await supabaseAdmin.from(TABLE).upsert(
      questions.map((question, position) => ({
        user_id: userId,
        franja,
        position,
        prompt: question.prompt,
        lines: question.lines,
        updated_at: now,
      })),
      { onConflict: 'user_id,franja,position' },
    );
    if (error) {
      logger.error('Error saving guided questions', { detail: error.message });
      return false;
    }
  }

  const { error: deleteError } = await supabaseAdmin
    .from(TABLE)
    .delete()
    .eq('user_id', userId)
    .eq('franja', franja)
    .gte('position', questions.length);

  if (deleteError) {
    logger.error('Error pruning guided questions', { detail: deleteError.message });
    return false;
  }
  return true;
}
