'use client';

import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import type { MoodCount } from '@/hooks/useChartData';
import { getMoodLabel } from '@/types/mood';

interface MoodDistributionChartProps {
  readonly data: readonly MoodCount[];
  readonly isDay: boolean;
}

function legendFormatter(value: string, _entry: unknown, textColor: string) {
  return <span style={{ color: textColor }}>{value}</span>;
}

const SLICE_OPACITY_STEP = 0.15;
const MIN_SLICE_OPACITY = 0.1;

export default function MoodDistributionChart({ data }: MoodDistributionChartProps) {
  const textColor = 'rgb(var(--ink-rgb))';
  const tooltipBg = 'rgb(var(--field-rgb))';
  const strokeColor = 'rgb(var(--ink-rgb))';

  if (data.length === 0) return null;

  const chartData = data.map((item, index) => ({
    name: getMoodLabel(item.mood),
    value: item.count,
    fillOpacity: Math.max(MIN_SLICE_OPACITY, 1 - index * SLICE_OPACITY_STEP),
  }));

  return (
    <ResponsiveContainer width="100%" height={200}>
      <PieChart>
        <Pie
          data={chartData}
          cx="50%"
          cy="50%"
          innerRadius={45}
          outerRadius={70}
          paddingAngle={3}
          dataKey="value"
          stroke={strokeColor}
          strokeWidth={1}
        >
          {chartData.map(entry => (
            <Cell key={entry.name} fill={strokeColor} fillOpacity={entry.fillOpacity} />
          ))}
        </Pie>
        <Tooltip
          contentStyle={{
            backgroundColor: tooltipBg,
            border: '1px solid rgb(var(--ink-rgb) / 0.1)',
            borderRadius: '8px',
            color: textColor,
            fontSize: 12,
          }}
          formatter={(value: number | undefined, name: string | undefined) => [value ?? 0, name ?? '']}
        />
        <Legend
          wrapperStyle={{ fontSize: 11, color: textColor }}
          iconSize={10}
          formatter={(value: string, entry: unknown) => legendFormatter(value, entry, textColor)}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}
