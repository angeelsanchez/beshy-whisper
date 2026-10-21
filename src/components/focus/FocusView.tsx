'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CircleAlert } from 'lucide-react';
import { useHabits } from '@/hooks/useHabits';
import FocusSetup, { type FocusHabitOption, type FocusStartIntent } from '@/components/focus/FocusSetup';
import FocusRunning, { type FocusBuildProgress } from '@/components/focus/FocusRunning';
import FocusFinishSheet from '@/components/focus/FocusFinishSheet';
import FocusAbandonedSheet from '@/components/focus/FocusAbandonedSheet';
import FocusHistoryList from '@/components/focus/FocusHistoryList';
import { useFocusSession } from '@/components/focus/useFocusSession';
import { useBuildTown } from '@/components/focus/useBuildTown';
import { useFocusViewPresence, useSharedFocusSession } from '@/components/focus/FocusSessionContext';
import type { FocusKind } from '@/lib/focus-sessions';
import type { TownView } from '@/lib/town';
import { isTargetLocked, saveLastBuildTarget } from '@/lib/build-targets';

interface FocusViewProps {
  /** Edificio pedido por enlace (`/focus?construir=biblioteca`), ya validado. */
  readonly requestedTarget?: FocusKind | null;
}

function buildProgressFor(town: TownView | null, kind: FocusKind): FocusBuildProgress | null {
  if (!town || isTargetLocked(town, kind)) return null;
  const district = town.districts.find((d) => d.kind === kind);
  return district ? { minutes: district.minutes, levelCap: town.limits.maxLevel } : null;
}

export default function FocusView({ requestedTarget = null }: FocusViewProps): React.ReactElement {
  const shared = useSharedFocusSession();
  const own = useFocusSession(shared === null);
  const focus = shared?.focus ?? own;
  useFocusViewPresence();
  const { habits } = useHabits();
  const build = useBuildTown();
  const [setupError, setSetupError] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);

  const timerHabits = useMemo<FocusHabitOption[]>(
    () => habits.filter((h) => h.tracking_type === 'timer' && h.is_active).map((h) => ({ id: h.id, name: h.name })),
    [habits],
  );

  const { reload: reloadTown, chooseDistrict } = build;
  const finishedId = focus.finished?.id ?? null;
  useEffect(() => {
    if (finishedId) void reloadTown();
  }, [finishedId, reloadTown]);

  const { start } = focus;
  const startBuilding = useCallback(async ({ request, chooseDistrict: mustChoose }: FocusStartIntent): Promise<void> => {
    if (mustChoose) {
      setChoosing(true);
      const failure = await chooseDistrict(request.kind);
      setChoosing(false);
      if (failure) {
        setSetupError(failure);
        return;
      }
    }
    setSetupError(null);
    saveLastBuildTarget(request.kind);
    await start(request);
  }, [chooseDistrict, start]);

  if (focus.loading || !build.loaded) {
    return <p className="py-12 text-center text-sm text-ink/70">Cargando foco...</p>;
  }

  const capReached = focus.history !== null && focus.history.todayMinutes >= focus.history.dailyCapMinutes;
  const remainingToday = focus.history ? Math.max(0, focus.history.dailyCapMinutes - focus.history.todayMinutes) : null;
  const paperMode = build.town?.settings.paperMode ?? false;

  return (
    <div className="space-y-6">
      {focus.error && (
        <p role="alert" className="flex items-center gap-2 text-sm font-medium text-ink">
          <CircleAlert className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          {focus.error}
        </p>
      )}

      {focus.open ? (
        <FocusRunning
          session={focus.open}
          build={buildProgressFor(build.town, focus.open.kind)}
          paperMode={paperMode}
          remainingTodayMinutes={remainingToday}
          nowMs={focus.nowMs}
          busy={focus.busy}
          onPause={() => void focus.control('pause')}
          onResume={() => void focus.control('resume')}
          onFinish={() => void focus.control('finish')}
          onAbandon={() => void focus.control('abandon')}
        />
      ) : (
        <FocusSetup
          habits={timerHabits}
          busy={focus.busy || choosing}
          town={build.town}
          requestedTarget={requestedTarget}
          error={setupError}
          onStart={(intent) => void startBuilding(intent)}
        />
      )}

      {focus.history && (
        <FocusHistoryList
          todayMinutes={focus.history.todayMinutes}
          dailyCapMinutes={focus.history.dailyCapMinutes}
          days={focus.history.days}
          sessions={focus.history.sessions}
        />
      )}

      {focus.finished && (
        <FocusFinishSheet
          session={focus.finished}
          capReached={capReached}
          busy={focus.busy}
          error={focus.sheetError}
          onSubmit={(data) => void focus.saveNote(data)}
          onClose={focus.closeSheet}
        />
      )}

      {focus.abandoned && <FocusAbandonedSheet session={focus.abandoned} paperMode={paperMode} onClose={focus.closeAbandoned} />}
    </div>
  );
}
