'use client';

import { useState } from 'react';
import { useActivityData } from '@/hooks/useActivityData';
import { getStreakGuidance } from '@/utils/streak-helpers';
import { daysSinceWeekStart } from '@/utils/date-helpers';

interface ActivityDay {
  date: string;
  count: number;
  hasDayPost: boolean;
  hasNightPost: boolean;
}

interface ActivityCalendarProps {
  readonly userId: string | null;
  readonly showStreakGuidance?: boolean;
}

export default function ActivityCalendar({ userId, showStreakGuidance = false }: ActivityCalendarProps) {
  const { days, streak, streakStatus, loading, streakStartDate } = useActivityData(userId);
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);

  if (loading) {
    return (
      <div>
        <div className="animate-pulse">
          <div className="h-4 w-32 bg-ink/20 rounded mb-3"></div>
          <div className="overflow-hidden">
            <div className="grid gap-0.5" style={{ gridTemplateColumns: 'repeat(53, minmax(0, 1fr))' }}>
              {Array.from({ length: 371 }).map((_, i) => (
                <div 
                  key={i} 
                  className="aspect-square rounded-sm bg-ink/10"
                  style={{ minWidth: '2px', maxWidth: '10px' }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const getIntensityClass = (count: number, hasDayPost: boolean, hasNightPost: boolean) => {
    if (count === 0) return 'bg-ink/10';
    if (hasDayPost && hasNightPost) return 'bg-ink';
    if (count === 1) return 'bg-ink/30';
    return 'bg-ink/60';
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('es-ES', { 
      weekday: 'short', 
      month: 'short', 
      day: 'numeric' 
    });
  };

  const getWeeksAndMonths = () => {
    const now = new Date();
    
    // Determine start date: either from streak start or one year ago
    let startDate = new Date();
    if (streakStartDate && streak > 0) {
      // Start from streak start date, but show up to 365 days
      const streakStart = new Date(streakStartDate);
      const maxStartDate = new Date();
      maxStartDate.setFullYear(maxStartDate.getFullYear() - 1);
      
      // Use streak start if it's within the last year, otherwise use one year ago
      startDate = streakStart > maxStartDate ? streakStart : maxStartDate;
    } else {
      // No streak, show last year
      startDate.setFullYear(startDate.getFullYear() - 1);
    }
    
    // Start from the beginning of the week that contains the start date
    // Keeps the time of day: the cells below are keyed with toISOString(), so local midnight would shift them a day.
    const startOfWeek = new Date(startDate);
    startOfWeek.setDate(startOfWeek.getDate() - daysSinceWeekStart(startOfWeek));
    
    const weeks: ActivityDay[][] = [];
    const monthLabels: { month: string; weekIndex: number }[] = [];
    
    // Generate weeks
    const currentDate = new Date(startOfWeek);
    while (currentDate <= now) {
      const week = [];
      for (let i = 0; i < 7; i++) {
        const dateStr = currentDate.toISOString().split('T')[0];
        const dayData = days.find(d => d.date === dateStr) || {
          date: dateStr,
          count: 0,
          hasDayPost: false,
          hasNightPost: false
        };
        week.push(dayData);
        currentDate.setDate(currentDate.getDate() + 1);
      }
      weeks.push(week);
    }
    
    // Create month labels only for key months (every ~3 months)
    const totalWeeks = weeks.length;
    const monthsToShow = [0, 3, 6, 9]; // Show months at 0, 3, 6, 9 month intervals
    
    monthsToShow.forEach(monthOffset => {
      const weekIndex = Math.floor((monthOffset / 12) * totalWeeks);
      if (weekIndex < weeks.length && weeks[weekIndex][0]) {
        const firstDayOfWeek = new Date(weeks[weekIndex][0].date);
        monthLabels.push({
          month: firstDayOfWeek.toLocaleDateString('es-ES', { month: 'short' }),
          weekIndex: weekIndex
        });
      }
    });
    
    return { weeks, monthLabels };
  };

  const { weeks, monthLabels } = getWeeksAndMonths();
  
  
  return (
    <div>
      {/* Header */}
      <div className="flex justify-between items-center mb-3">
        <h3 className="text-meta font-medium">Actividad del año</h3>
        <div className="text-meta text-ink/70 tabular-nums">
          <span>Racha: {streak} {streak === 1 ? 'día' : 'días'}</span>
        </div>
      </div>

      {showStreakGuidance && (() => {
        const guidance = getStreakGuidance({ streak, status: streakStatus, startDate: streakStartDate, graceDates: [] });
        return guidance ? (
          <p className="text-meta text-ink/70 mb-3" data-testid="streak-guidance">{guidance}</p>
        ) : null;
      })()}

      {/* Month labels */}
      <div className="flex justify-between mb-2 text-meta text-ink/70">
        {monthLabels.map((monthLabel, i) => (
          <div key={i} className="text-left">
            {monthLabel.month}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="relative overflow-hidden">
        <div className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 10px))` }}>
          {weeks.map((week, weekIndex) => (
            <div key={weekIndex} className="grid gap-0.5">
              {week.map((day) => (
                <div
                  key={day.date}
                  className={`aspect-square w-full rounded-sm ${getIntensityClass(
                    day.count, 
                    day.hasDayPost, 
                    day.hasNightPost
                  )}`}
                  onMouseEnter={() => setHoveredDay(day.date)}
                  onMouseLeave={() => setHoveredDay(null)}
                  title={`${formatDate(day.date)}: ${day.count} whisper${day.count !== 1 ? 's' : ''}`}
                />
              ))}
            </div>
          ))}
        </div>

        {/* Tooltip */}
        {hoveredDay && (
          <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-2 py-1 rounded text-meta whitespace-nowrap z-10 bg-ink text-canvas">
            {(() => {
              const day = weeks.flat().find(d => d.date === hoveredDay);
              if (!day) return '';
              
              return `${formatDate(day.date)}: ${day.count} whisper${day.count !== 1 ? 's' : ''}`;
            })()}
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex items-center justify-between mt-3 text-meta text-ink/70">
        <span>Menos</span>
        <div className="flex items-center gap-1">
          <div className="w-2 h-2 rounded-sm bg-ink/10" />
          <div className="w-2 h-2 rounded-sm bg-ink/30" />
          <div className="w-2 h-2 rounded-sm bg-ink/60" />
          <div className="w-2 h-2 rounded-sm bg-ink" />
        </div>
        <span>Más</span>
      </div>
    </div>
  );
}