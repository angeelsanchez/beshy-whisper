'use client';

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import type { WeeklyPostData } from '@/hooks/useChartData';

interface PostingFrequencyChartProps {
  readonly data: readonly WeeklyPostData[];
  readonly isDay: boolean;
}

export default function PostingFrequencyChart({ data }: PostingFrequencyChartProps) {
  const textColor = 'rgb(var(--ink-rgb))';
  const barColor = 'rgb(var(--ink-rgb))';
  const gridColor = 'rgb(var(--ink-rgb) / 0.1)';
  const tooltipBg = 'rgb(var(--field-rgb))';

  if (data.length === 0) return null;

  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={[...data]} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
        <CartesianGrid stroke={gridColor} />
        <XAxis
          dataKey="week"
          tick={{ fill: textColor, fontSize: 10 }}
          tickLine={false}
          axisLine={{ stroke: gridColor }}
          interval="preserveStartEnd"
        />
        <YAxis
          tick={{ fill: textColor, fontSize: 10 }}
          tickLine={false}
          axisLine={{ stroke: gridColor }}
          allowDecimals={false}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: tooltipBg,
            border: '1px solid rgb(var(--ink-rgb) / 0.1)',
            borderRadius: '8px',
            color: textColor,
            fontSize: 12,
          }}
          labelStyle={{ color: textColor, fontWeight: 500 }}
          formatter={(value: number | undefined) => [value ?? 0, 'Whispers']}
        />
        <Bar
          dataKey="count"
          fill={barColor}
          radius={[4, 4, 0, 0]}
          maxBarSize={40}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
