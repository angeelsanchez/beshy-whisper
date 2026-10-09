'use client';

import { HabitStatData } from '@/hooks/useHabitStats';
import HabitLevelRow from '@/components/HabitLevelRow';
import HabitLinkPartnerIndicator from '@/components/HabitLinkPartnerIndicator';
import HabitChartsSimple from '@/components/HabitChartsSimple';
import type { HabitLink } from '@/hooks/useHabitLinks';
import { useAuthSession } from '@/hooks/useAuthSession';

interface HabitStatsProps {
  readonly stats: HabitStatData[];
  readonly isDay?: boolean;
  readonly onHabitsChanged?: () => void;
  readonly activeLinks?: HabitLink[];
  readonly currentUserId?: string;
}

export default function HabitStats({ stats, onHabitsChanged, activeLinks = [], currentUserId }: Readonly<HabitStatsProps>): React.ReactElement | null {
  const { session } = useAuthSession();

  if (stats.length === 0 || !session?.user?.id) return null;

  const progressiveStats = stats.filter(s => s.hasProgression && s.currentLevel !== null && s.maxLevel !== null);

  return (
    <div className="space-y-8">
      <HabitChartsSimple />

      {progressiveStats.length > 0 && (
        <section className="border-t border-ink/10 pt-6 space-y-3">
          <h3 className="text-heading font-semibold text-ink">
            Niveles
          </h3>
          {progressiveStats.map(s => (
            <HabitLevelRow
              key={s.habitId}
              habitId={s.habitId}
              habitName={s.habitName}
              shouldSuggestAdvance={s.shouldSuggestAdvance}
              currentLevel={s.currentLevel!}
              maxLevel={s.maxLevel!}
              onChanged={onHabitsChanged}
            />
          ))}
        </section>
      )}

      {activeLinks.length > 0 && currentUserId && (
        <section className="border-t border-ink/10 pt-6 space-y-2">
          <h3 className="text-heading font-semibold text-ink">
            Compañeros de hábito
          </h3>
          {activeLinks.map(link => (
            <HabitLinkPartnerIndicator
              key={link.id}
              link={link}
              currentUserId={currentUserId}
            />
          ))}
        </section>
      )}
    </div>
  );
}
