import { logger } from '@/lib/logger';
import { getTodayDate } from '@/utils/date-helpers';
import { requireMinPlan } from '@/lib/entitlements';
import { sendPushToUserIfEnabled } from '@/lib/push-notify';
import { getBatchUserPreferences, isNotificationEnabled } from '@/lib/notification-preferences';
import { buildFrogNudgeCopy, isWithinNudgeWindow, shouldNudgeForFrog } from '@/lib/frogs';
import {
  claimNudge,
  getFrogsForUsersOnDate,
  listEnabledNudgeSettings,
  releaseNudge,
  type FrogSettingsRow,
} from '@/lib/frogs-store';

const MINUTES_PER_HOUR = 60;
const FROG_NUDGE_TAG = 'frog-nudge';
const FROG_NUDGE_URL = '/sapo';

export interface FrogNudgeResult {
  readonly candidates: number;
  readonly sent: number;
}

function currentMinutes(now: Date): number {
  return now.getHours() * MINUTES_PER_HOUR + now.getMinutes();
}

function isDue(setting: FrogSettingsRow, today: string, nowMinutes: number): setting is FrogSettingsRow & { readonly nudge_time: string } {
  return (
    setting.nudge_time !== null &&
    setting.last_nudged_on !== today &&
    isWithinNudgeWindow(setting.nudge_time, nowMinutes)
  );
}

interface NudgeOneInput {
  readonly setting: FrogSettingsRow;
  readonly today: string;
  readonly firstStep: string | null;
}

async function nudgeOne({ setting, today, firstStep }: NudgeOneInput): Promise<boolean> {
  if (!(await requireMinPlan(setting.user_id, 'plus'))) return false;
  if (!(await claimNudge(setting.user_id, today, setting.last_nudged_on))) return false;

  const copy = buildFrogNudgeCopy(firstStep);
  const sent = await sendPushToUserIfEnabled(
    setting.user_id,
    { title: copy.title, body: copy.body, tag: FROG_NUDGE_TAG, data: { url: FROG_NUDGE_URL, type: 'frog_nudge' } },
    'frog_nudge'
  );
  if (!sent) await releaseNudge(setting.user_id, setting.last_nudged_on);
  return sent;
}

/**
 * Un aviso matinal como máximo por usuario y día, a la hora que eligió, solo
 * si es Plus+, tiene el tipo `frog_nudge` activado y su sapo de hoy no tiene
 * aún el primer paso hecho (o no ha nombrado ninguno).
 */
export async function sendFrogNudges(now: Date = new Date()): Promise<FrogNudgeResult> {
  const today = getTodayDate();
  const nowMinutes = currentMinutes(now);
  const due = (await listEnabledNudgeSettings()).filter((s) => isDue(s, today, nowMinutes));
  if (due.length === 0) return { candidates: 0, sent: 0 };

  const userIds = due.map((s) => s.user_id);
  const [prefs, frogs] = await Promise.all([getBatchUserPreferences(userIds), getFrogsForUsersOnDate(userIds, today)]);

  let sent = 0;
  for (const setting of due) {
    const frog = frogs.get(setting.user_id) ?? null;
    if (!shouldNudgeForFrog(frog)) continue;
    if (!isNotificationEnabled(prefs.get(setting.user_id) ?? null, 'frog_nudge')) continue;
    try {
      if (await nudgeOne({ setting, today, firstStep: frog?.first_step ?? null })) sent++;
    } catch (error) {
      logger.error('Error sending frog nudge', {
        userId: setting.user_id,
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  }

  logger.info('Frog nudges processed', { candidates: due.length, sent });
  return { candidates: due.length, sent };
}
