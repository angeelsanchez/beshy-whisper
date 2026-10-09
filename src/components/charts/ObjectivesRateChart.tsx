'use client';

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import type { WeeklyObjectivesRate } from '@/hooks/useChartData';

interface ObjectivesRateChartProps {
  readonly data: readonly WeeklyObjectivesRate[];
  readonly isDay: boolean;
}

export default function ObjectivesRateChart({ data }: ObjectivesRateChartProps) {
  const textColor = 'rgb(var(--ink-rgb))';
  const areaColor = 'rgb(var(--ink-rgb))';
  const gridColor = 'rgb(var(--ink-rgb) / 0.1)';
  const tooltipBg = 'rgb(var(--field-rgb))';
  const areaFillColor = 'rgb(var(--ink-rgb) / 0.1)';

  if (data.length === 0) return null;

  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={[...data]} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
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
          domain={[0, 100]}
          tickFormatter={(value: number) => `${value}%`}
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
          formatter={(value: number | undefined) => [`${value ?? 0}%`, 'Completados']}
        />
        <Area
          type="monotone"
          dataKey="rate"
          stroke={areaColor}
          fill={areaFillColor}
          strokeWidth={2}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
