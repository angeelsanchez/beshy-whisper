'use client';

import { useState, useMemo, useCallback } from 'react';
import OnboardingHint from '@/components/onboarding/OnboardingHint';
import { useRouter } from 'next/navigation';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useTheme } from '@/context/ThemeContext';
import { useHabits, type Habit } from '@/hooks/useHabits';
import { useHabitLogs } from '@/hooks/useHabitLogs';
import { useHabitStats, type HabitStatData } from '@/hooks/useHabitStats';
import { useTimer } from '@/hooks/useTimer';
import { useHabitLinks, type HabitLink } from '@/hooks/useHabitLinks';
import CommunityTab from '@/components/CommunityTab';
import HabitTrackerTab from '@/components/HabitTrackerTab';
import HabitProgressTab from '@/components/HabitProgressTab';
import HabitTabs from '@/components/HabitTabs';
import FocusView from '@/components/focus/FocusView';
import FrogTodayCard from '@/components/frogs/FrogTodayCard';
import SapoView from '@/components/frogs/SapoView';
import PartnerRequests from '@/components/PartnerRequests';
import { PlanWindowNote } from '@/components/HabitChartsSimple';

type Tab = 'tracker' | 'frog' | 'focus' | 'progress' | 'community';

const TAB_OPTIONS: readonly { readonly value: Tab; readonly label: string }[] = [
  { value: 'tracker', label: 'Hábitos' },
  { value: 'frog', label: 'Sapo' },
  { value: 'focus', label: 'Foco' },
  { value: 'progress', label: 'Progreso' },
  { value: 'community', label: 'Grupos' },
];

function formatToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getCurrentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

interface TabContentProps {
  readonly activeTab: Tab;
  readonly isDay: boolean;
  readonly habitsLoading: boolean;
  readonly habits: Habit[];
  readonly stats: HabitStatData[];
  readonly statsWindowLimited: boolean;
  readonly statsWindowDays: number | null;
  readonly isCompleted: (habitId: string, date: string) => boolean;
  readonly getValue: (habitId: string, date: string) => number;
  readonly toggling: boolean;
  readonly today: string;
  readonly activeTimerHabitId: string | null;
  readonly elapsedSeconds: number;
  readonly onToggle: (habitId: string, date?: string) => void;
  readonly onIncrement: (habitId: string, amount: number, date?: string) => void;
  readonly onTimerStart: (habitId: string) => void;
  readonly onTimerStop: () => void;
  readonly onEdit: (habitId: string) => void;
  readonly onAdd: () => void;
  readonly onHabitsChanged: () => void;
  readonly activeLinks: HabitLink[];
  readonly currentUserId: string;
  readonly completedMap: ReadonlyMap<string, ReadonlySet<string>>;
}

function renderTabContent({
  activeTab,
  isDay,
  habitsLoading,
  habits,
  stats,
  statsWindowLimited,
  statsWindowDays,
  isCompleted,
  getValue,
  toggling,
  today,
  activeTimerHabitId,
  elapsedSeconds,
  onToggle,
  onIncrement,
  onTimerStart,
  onTimerStop,
  onEdit,
  onAdd,
  onHabitsChanged,
  activeLinks,
  currentUserId,
  completedMap,
}: TabContentProps): React.ReactElement {
  if (activeTab === 'tracker') {
    if (habitsLoading) {
      return (
        <div className="text-center py-12 text-sm text-ink/70">
          Cargando hábitos...
        </div>
      );
    }
    return (
      <div className="space-y-4">
        <FrogTodayCard />
        <PartnerRequests />
        <HabitTrackerTab
          habits={habits}
          stats={stats}
          isCompleted={isCompleted}
          getValue={getValue}
          toggling={toggling}
          today={today}
          activeTimerHabitId={activeTimerHabitId}
          elapsedSeconds={elapsedSeconds}
          completedMap={completedMap}
          onToggle={onToggle}
          onIncrement={onIncrement}
          onTimerStart={onTimerStart}
          onTimerStop={onTimerStop}
          onEdit={onEdit}
          onAdd={onAdd}
        />
      </div>
    );
  }

  if (activeTab === 'frog') {
    return <SapoView embedded />;
  }

  if (activeTab === 'focus') {
    return <FocusView />;
  }

  if (activeTab === 'progress') {
    return (
      <div className="space-y-4">
        {statsWindowLimited && <PlanWindowNote windowDays={statsWindowDays} />}
        <HabitProgressTab
          stats={stats}
          isDay={isDay}
          onHabitsChanged={onHabitsChanged}
          activeLinks={activeLinks}
          currentUserId={currentUserId}
        />
      </div>
    );
  }

  return <CommunityTab />;
}

export default function HabitsPage(): React.ReactElement | null {
  const router = useRouter();
  const { session, isLoading: authLoading } = useAuthSession();
  const { isDay } = useTheme();
  const { habits, loading: habitsLoading } = useHabits();
  const habitIds = useMemo(() => habits.map(h => h.id), [habits]);
  const { isCompleted, getValue, toggleLog, incrementLog, toggling, completedMap } = useHabitLogs(habitIds, getCurrentMonth());
  const { stats, windowLimited: statsWindowLimited, windowDays: statsWindowDays, refetch: refetchStats } = useHabitStats();
  const { activeTimer, elapsedSeconds, start: startTimer, stop: stopTimer, cancel: cancelTimer } = useTimer();
  const { activeLinks } = useHabitLinks();

  const [activeTab, setActiveTab] = useState<Tab>('tracker');
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const today = formatToday();

  const showToastMessage = useCallback((message: string) => {
    setToastMessage(message);
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  }, []);

  const handleToggle = useCallback(async (habitId: string, date?: string) => {
    const result = await toggleLog(habitId, date);
    if (result?.milestone) {
      showToastMessage(result.milestone.message);
    }
    refetchStats();
  }, [toggleLog, refetchStats, showToastMessage]);

  const handleIncrement = useCallback(async (habitId: string, amount: number, date?: string) => {
    const result = await incrementLog(habitId, amount, date);
    if (result?.milestone) {
      showToastMessage(result.milestone.message);
    }
    refetchStats();
  }, [incrementLog, refetchStats, showToastMessage]);

  const handleTimerStart = useCallback((habitId: string) => {
    startTimer(habitId);
  }, [startTimer]);

  const handleTimerStop = useCallback(async () => {
    const timerHabitId = activeTimer?.habitId;
    if (!timerHabitId) {
      cancelTimer();
      return;
    }

    const elapsedMinutes = stopTimer();
    if (elapsedMinutes <= 0) return;

    const result = await incrementLog(timerHabitId, elapsedMinutes);
    if (result?.milestone) {
      showToastMessage(result.milestone.message);
    }
    refetchStats();
  }, [activeTimer, stopTimer, cancelTimer, incrementLog, refetchStats, showToastMessage]);


  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <p className="text-sm text-ink/70">
          Cargando...
        </p>
      </div>
    );
  }

  if (!session) {
    router.replace('/login');
    return null;
  }

  return (
    <div className="min-h-screen pb-24 lg:pb-8 lg:pl-20 bg-canvas">
      <div className="max-w-lg mx-auto px-4 pt-6 space-y-4">
        <h1 className="text-title font-semibold text-ink">
          Hoy
        </h1>

        <OnboardingHint />

        <HabitTabs
          options={TAB_OPTIONS}
          value={activeTab}
          onChange={setActiveTab}
          ariaLabel="Secciones de hoy"
          compact
        />

        {renderTabContent({
          activeTab,
          isDay,
          habitsLoading,
          habits,
          stats,
          statsWindowLimited,
          statsWindowDays,
          isCompleted,
          getValue,
          toggling,
          today,
          activeTimerHabitId: activeTimer?.habitId ?? null,
          elapsedSeconds,
          onToggle: handleToggle,
          onIncrement: handleIncrement,
          onTimerStart: handleTimerStart,
          onTimerStop: handleTimerStop,
          onEdit: (habitId) => router.push(`/habits/edit/${habitId}`),
          onAdd: () => router.push('/habits/new'),
          onHabitsChanged: refetchStats,
          activeLinks,
          currentUserId: session.user.id,
          completedMap,
        })}
      </div>

      {showToast && (
        <div
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}
          role="status"
          className="fixed left-1/2 -translate-x-1/2 bg-ink text-canvas px-6 py-3 rounded-lg text-sm z-[70]"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
