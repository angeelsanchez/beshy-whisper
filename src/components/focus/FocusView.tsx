'use client';

import { useMemo } from 'react';
import { CircleAlert } from 'lucide-react';
import { useHabits } from '@/hooks/useHabits';
import FocusSetup, { type FocusHabitOption } from '@/components/focus/FocusSetup';
import FocusRunning from '@/components/focus/FocusRunning';
import FocusFinishSheet from '@/components/focus/FocusFinishSheet';
import FocusHistoryList from '@/components/focus/FocusHistoryList';
import { useFocusSession } from '@/components/focus/useFocusSession';
import { useFocusViewPresence, useSharedFocusSession } from '@/components/focus/FocusSessionContext';

export default function FocusView(): React.ReactElement {
  const shared = useSharedFocusSession();
  const own = useFocusSession(shared === null);
  const focus = shared?.focus ?? own;
  useFocusViewPresence();
  const { habits } = useHabits();

  const timerHabits = useMemo<FocusHabitOption[]>(
    () => habits.filter((h) => h.tracking_type === 'timer' && h.is_active).map((h) => ({ id: h.id, name: h.name })),
    [habits],
  );

  if (focus.loading) {
    return <p className="py-12 text-center text-sm text-ink/70">Cargando foco...</p>;
  }

  const capReached = focus.history !== null && focus.history.todayMinutes >= focus.history.dailyCapMinutes;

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
          nowMs={focus.nowMs}
          busy={focus.busy}
          onPause={() => void focus.control('pause')}
          onResume={() => void focus.control('resume')}
          onFinish={() => void focus.control('finish')}
          onAbandon={() => void focus.control('abandon')}
        />
      ) : (
        <FocusSetup habits={timerHabits} busy={focus.busy} onStart={(req) => void focus.start(req)} />
      )}

      {focus.history && (
        <FocusHistoryList
          todayMinutes={focus.history.todayMinutes}
          dailyCapMinutes={focus.history.dailyCapMinutes}
          days={focus.history.days}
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
    </div>
  );
}
