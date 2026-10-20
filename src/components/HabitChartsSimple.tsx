'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line } from 'recharts';
import { EyeOff, Eye, Download, Check } from 'lucide-react';
import HabitTabs from '@/components/HabitTabs';
import { logger } from '@/lib/logger';
import { getPricingHref } from '@/lib/upgrade';
import { useIsTwa } from '@/hooks/useIsTwa';
import { exportHabitsToExcel } from '@/utils/export-excel';

type ChartView = 'week' | 'month' | 'year';

interface GlobalChartData {
  date?: string;
  week?: string;
  month?: string;
  label: string;
  percentage: number;
}

interface HabitChartData {
  habitId: string;
  habitName: string;
  data: GlobalChartData[];
}

interface ChartDataResponse {
  success: boolean;
  global: GlobalChartData[];
  habits: HabitChartData[];
  availableHabits: Array<{ id: string; name: string }>;
  windowDays?: number | null;
  windowLimited?: boolean;
}

interface HabitChartsSimpleProps {
  readonly isDay?: boolean;
}

const MAX_COMPARED_HABITS = 5;
const INK = 'rgb(var(--ink-rgb))';
const GRID_STROKE = 'rgb(var(--ink-rgb) / 0.1)';
const AXIS_TICK = { fontSize: 12, fill: 'rgb(var(--ink-rgb) / 0.7)' } as const;

const LINE_STYLES: readonly { readonly opacity: number; readonly dash?: string }[] = [
  { opacity: 1 },
  { opacity: 1, dash: '6 4' },
  { opacity: 0.6 },
  { opacity: 0.6, dash: '6 4' },
  { opacity: 0.3 },
];

const TOOLTIP_STYLE = {
  backgroundColor: 'rgb(var(--canvas-rgb))',
  border: '1px solid rgb(var(--ink-rgb) / 0.2)',
  borderRadius: '8px',
} as const;

const VIEW_LABELS: Record<ChartView, string> = { week: 'Semana', month: 'Mes', year: 'Año' };
const VIEW_OPTIONS: readonly { readonly value: ChartView; readonly label: string }[] = [
  { value: 'week', label: VIEW_LABELS.week },
  { value: 'month', label: VIEW_LABELS.month },
  { value: 'year', label: VIEW_LABELS.year },
];

const DAYS_PER_YEAR = 365;

export function describeStatsWindow(days: number): string {
  return days >= DAYS_PER_YEAR ? 'los últimos 12 meses' : `los últimos ${days} días`;
}

/** Línea discreta cuando el plan recorta el histórico (`windowLimited` de stats/chart-data). */
export function PlanWindowNote({ windowDays }: { readonly windowDays: number | null }): React.ReactElement | null {
  const pricingHref = getPricingHref(useIsTwa());
  if (pricingHref === null && windowDays === null) return null;

  return (
    <p className="text-meta text-ink/70">
      {windowDays !== null && `Ves ${describeStatsWindow(windowDays)}. `}
      {pricingHref && (
        <Link href={pricingHref} className="font-medium text-ink underline underline-offset-4 active:opacity-60">
          Mejora tu plan para ver más
        </Link>
      )}
    </p>
  );
}

export default function HabitChartsSimple(_props: HabitChartsSimpleProps) {
  const [view, setView] = useState<ChartView>('week');
  const [globalData, setGlobalData] = useState<GlobalChartData[]>([]);
  const [habitsData, setHabitsData] = useState<HabitChartData[]>([]);
  const [availableHabits, setAvailableHabits] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedHabits, setSelectedHabits] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [hideEmpty, setHideEmpty] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [windowLimit, setWindowLimit] = useState<{ readonly limited: boolean; readonly days: number | null }>({
    limited: false,
    days: null,
  });

  useEffect(() => {
    const loadChartData = async () => {
      try {
        const params = new URLSearchParams({
          view,
          ...(selectedHabits.length > 0 && { habitIds: selectedHabits.join(',') }),
        });

        const response = await fetch(`/api/habits/chart-data?${params}`);
        if (!response.ok) {
          throw new Error('Failed to load chart data');
        }

        const data: ChartDataResponse = await response.json();
        setGlobalData(data.global);
        setHabitsData(data.habits);
        setAvailableHabits(data.availableHabits);
        setWindowLimit({ limited: data.windowLimited === true, days: data.windowDays ?? null });
      } catch (error) {
        logger.error('Error loading chart data', { error: String(error) });
      } finally {
        setLoading(false);
      }
    };

    loadChartData();
  }, [view, selectedHabits]);

  const toggleHabitSelection = (habitId: string) => {
    if (selectedHabits.includes(habitId)) {
      setSelectedHabits(selectedHabits.filter(id => id !== habitId));
    } else if (selectedHabits.length < MAX_COMPARED_HABITS) {
      setSelectedHabits([...selectedHabits, habitId]);
    }
  };

  const textMuted = 'text-ink/70';
  const iconButton = 'p-2 rounded-lg transition-opacity active:opacity-60 disabled:opacity-40 text-ink/70';

  if (loading) {
    return (
      <div>
        <p className={`text-sm ${textMuted}`}>Cargando gráficas...</p>
      </div>
    );
  }

  const filteredGlobalData = hideEmpty ? globalData.filter(d => d.percentage > 0) : globalData;

  const handleExport = async (): Promise<void> => {
    setExporting(true);
    try {
      await exportHabitsToExcel({
        globalData,
        habitsData,
        viewLabel: VIEW_LABELS[view],
      });
    } catch (error) {
      logger.error('Error exporting habits to Excel', { error: String(error) });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-heading font-semibold text-ink">
            Cumplimiento global
          </h2>
          <div className="flex items-center">
            <button
              onClick={handleExport}
              disabled={exporting}
              className={iconButton}
              title="Exportar a Excel"
              aria-label="Exportar a Excel"
            >
              <Download className="w-[18px] h-[18px]" strokeWidth={1.5} />
            </button>
            <button
              onClick={() => setHideEmpty(prev => !prev)}
              className={iconButton}
              title={hideEmpty ? 'Mostrar períodos vacíos' : 'Ocultar períodos vacíos'}
              aria-label={hideEmpty ? 'Mostrar períodos vacíos' : 'Ocultar períodos vacíos'}
              aria-pressed={hideEmpty}
            >
              {hideEmpty
                ? <Eye className="w-[18px] h-[18px]" strokeWidth={1.5} />
                : <EyeOff className="w-[18px] h-[18px]" strokeWidth={1.5} />}
            </button>
          </div>
        </div>

        <HabitTabs options={VIEW_OPTIONS} value={view} onChange={setView} ariaLabel="Periodo" role="group" />

        {windowLimit.limited && <PlanWindowNote windowDays={windowLimit.days} />}

        {filteredGlobalData.length > 0 && (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={filteredGlobalData}>
              <CartesianGrid stroke={GRID_STROKE} vertical={false} />
              <XAxis dataKey="label" tick={AXIS_TICK} stroke={GRID_STROKE} />
              <YAxis tick={AXIS_TICK} stroke={GRID_STROKE} domain={[0, 100]} />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                labelStyle={{ color: INK }}
                formatter={(value: number | undefined) => [`${value ?? 0}%`, 'Cumplimiento']}
              />
              <Bar dataKey="percentage" name="Cumplimiento" fill={INK} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {availableHabits.length > 0 && (
        <div>
          <h3 className="text-sm font-medium mb-2 text-ink">
            Comparar hábitos (hasta {MAX_COMPARED_HABITS})
          </h3>
          <div className="flex flex-wrap gap-2 mb-4">
            {availableHabits.map(habit => {
              const selected = selectedHabits.includes(habit.id);
              return (
                <button
                  key={habit.id}
                  onClick={() => toggleHabitSelection(habit.id)}
                  aria-pressed={selected}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 text-meta font-medium rounded-full border transition-colors active:opacity-60 ${
                    selected ? 'border-ink text-ink' : 'border-ink/20 text-ink/70'
                  }`}
                >
                  {habit.name}
                  {selected && <Check className="w-3.5 h-3.5" strokeWidth={1.5} />}
                </button>
              );
            })}
          </div>

          {habitsData.length > 0 && (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={habitsData[0]?.data || []}>
                <CartesianGrid stroke={GRID_STROKE} vertical={false} />
                <XAxis dataKey="label" tick={AXIS_TICK} stroke={GRID_STROKE} />
                <YAxis tick={AXIS_TICK} stroke={GRID_STROKE} domain={[0, 100]} />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  labelStyle={{ color: INK }}
                  formatter={(value: number | undefined) => [`${value ?? 0}%`]}
                />
                <Legend />
                {habitsData.map((habit, idx) => {
                  const lineStyle = LINE_STYLES[idx % LINE_STYLES.length];
                  return (
                    <Line
                      key={habit.habitId}
                      data={habit.data}
                      dataKey="percentage"
                      name={habit.habitName}
                      stroke={INK}
                      strokeOpacity={lineStyle.opacity}
                      strokeDasharray={lineStyle.dash}
                      dot={false}
                      strokeWidth={2}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          )}

          {selectedHabits.length === 0 && (
            <p className={`text-sm text-center py-8 ${textMuted}`}>
              Selecciona hasta {MAX_COMPARED_HABITS} hábitos para comparar
            </p>
          )}
        </div>
      )}
    </div>
  );
}
