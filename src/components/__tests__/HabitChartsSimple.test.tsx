import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

const mockExportHabitsToExcel = vi.fn().mockResolvedValue(undefined);
vi.mock('@/utils/export-excel', () => ({
  exportHabitsToExcel: (...args: unknown[]) => mockExportHabitsToExcel(...args),
}));

const mockChartData = {
  success: true,
  global: [
    { label: 'L', percentage: 80, date: '2026-02-16' },
    { label: 'M', percentage: 0, date: '2026-02-17' },
    { label: 'X', percentage: 60, date: '2026-02-18' },
    { label: 'J', percentage: 0, date: '2026-02-19' },
    { label: 'V', percentage: 100, date: '2026-02-20' },
  ],
  habits: [],
  availableHabits: [{ id: 'h1', name: 'Meditar' }],
};

global.fetch = vi.fn();

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div data-testid="responsive-container">{children}</div>,
  BarChart: ({ children, data }: { children: React.ReactNode; data: unknown[] }) => <div data-testid="bar-chart" data-bars={data.length}>{children}</div>,
  Bar: () => <div data-testid="bar" />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  CartesianGrid: () => <div />,
  Tooltip: () => <div />,
  Legend: () => <div />,
  LineChart: ({ children }: { children: React.ReactNode }) => <div data-testid="line-chart">{children}</div>,
  Line: (props: { stroke: string; strokeOpacity: number; strokeDasharray?: string; name: string }) => (
    <div data-testid="line" data-stroke={props.stroke} data-opacity={props.strokeOpacity} data-dash={props.strokeDasharray ?? ''} data-name={props.name} />
  ),
}));

import HabitChartsSimple, { describeStatsWindow, PlanWindowNote } from '../HabitChartsSimple';

describe('HabitChartsSimple', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockChartData),
    });
  });

  it('renders loading state initially', () => {
    render(<HabitChartsSimple isDay={true} />);
    expect(screen.getByText('Cargando gráficas...')).toBeDefined();
  });

  it('renders chart after data loads', async () => {
    render(<HabitChartsSimple isDay={true} />);
    await waitFor(() => {
      expect(screen.getByText('Cumplimiento global')).toBeDefined();
    });
  });

  it('renders view toggle buttons', async () => {
    render(<HabitChartsSimple isDay={true} />);
    await waitFor(() => {
      expect(screen.getByText('Semana')).toBeDefined();
      expect(screen.getByText('Mes')).toBeDefined();
      expect(screen.getByText('Año')).toBeDefined();
    });
  });

  it('filters empty bars when hide-empty is toggled', async () => {
    const user = userEvent.setup();
    render(<HabitChartsSimple isDay={true} />);

    await waitFor(() => {
      expect(screen.getByTestId('bar-chart')).toBeDefined();
    });

    const barChart = screen.getByTestId('bar-chart');
    expect(barChart.getAttribute('data-bars')).toBe('5');

    const hideEmptyBtn = screen.getByTitle('Ocultar períodos vacíos');
    await user.click(hideEmptyBtn);

    await waitFor(() => {
      const updatedChart = screen.getByTestId('bar-chart');
      expect(updatedChart.getAttribute('data-bars')).toBe('3');
    });
  });

  it('calls exportHabitsToExcel on export click', async () => {
    const user = userEvent.setup();

    render(<HabitChartsSimple isDay={true} />);
    await waitFor(() => {
      expect(screen.getByTitle('Exportar a Excel')).toBeDefined();
    });

    await user.click(screen.getByTitle('Exportar a Excel'));

    await waitFor(() => {
      expect(mockExportHabitsToExcel).toHaveBeenCalledWith({
        globalData: mockChartData.global,
        habitsData: [],
        viewLabel: 'Semana',
      });
    });
  });

  it('switches view when clicking Mes button', async () => {
    const user = userEvent.setup();
    render(<HabitChartsSimple isDay={true} />);

    await waitFor(() => {
      expect(screen.getByText('Mes')).toBeDefined();
    });

    await user.click(screen.getByText('Mes'));

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('view=month'),
    );
  });

  it('draws compared habits in ink only, distinguished by opacity and dash', async () => {
    const habitSeries = ['A', 'B', 'C'].map((name, i) => ({
      habitId: `h${i}`,
      habitName: name,
      data: [{ label: 'L', percentage: 50 }],
    }));
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ ...mockChartData, habits: habitSeries }),
    });

    render(<HabitChartsSimple />);
    const lines = await screen.findAllByTestId('line');

    expect(lines).toHaveLength(3);
    for (const line of lines) {
      expect(line.getAttribute('data-stroke')).toBe('rgb(var(--ink-rgb))');
    }
    const styles = lines.map(l => `${l.getAttribute('data-opacity')}|${l.getAttribute('data-dash')}`);
    expect(new Set(styles).size).toBe(3);
  });

  it('marks selected comparison habits with aria-pressed', async () => {
    const user = userEvent.setup();
    render(<HabitChartsSimple />);
    const chip = await screen.findByRole('button', { name: 'Meditar' });
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    await user.click(chip);
    expect(screen.getByRole('button', { name: 'Meditar' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('shows the active period as an underlined text tab', async () => {
    render(<HabitChartsSimple />);
    const week = await screen.findByRole('button', { name: 'Semana' });
    expect(week.getAttribute('aria-pressed')).toBe('true');
    expect(week.className).toContain('border-ink');
  });

  it('shows a quiet upgrade line when the plan limits the window', async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ ...mockChartData, windowDays: 30, windowLimited: true }),
    });
    render(<HabitChartsSimple />);
    const link = await screen.findByRole('link', { name: 'Mejora tu plan para ver más' });
    expect(link.getAttribute('href')).toBe('/precios');
    expect(screen.getByText(/Ves los últimos 30 días/)).toBeDefined();
  });

  it('does not show the upgrade line when the window is complete', async () => {
    render(<HabitChartsSimple />);
    await screen.findByText('Cumplimiento global');
    expect(screen.queryByRole('link', { name: 'Mejora tu plan para ver más' })).toBeNull();
  });
});

describe('describeStatsWindow / PlanWindowNote', () => {
  it('describes 30 days and 12 months', () => {
    expect(describeStatsWindow(30)).toBe('los últimos 30 días');
    expect(describeStatsWindow(365)).toBe('los últimos 12 meses');
  });

  it('renders only the link when the window size is unknown', () => {
    render(<PlanWindowNote windowDays={null} />);
    expect(screen.getByRole('link', { name: 'Mejora tu plan para ver más' })).toBeDefined();
    expect(screen.queryByText(/Ves los últimos/)).toBeNull();
  });
});

describe('PlanWindowNote inside the TWA', () => {
  afterEach(() => sessionStorage.clear());

  it('keeps the window description but drops the upgrade link', () => {
    sessionStorage.setItem('bsy_twa', '1');
    render(<PlanWindowNote windowDays={30} />);
    expect(screen.getByText(/Ves los últimos 30 días/)).toBeDefined();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText(/Mejora tu plan/)).toBeNull();
  });

  it('renders nothing when there is nothing neutral to say', () => {
    sessionStorage.setItem('bsy_twa', '1');
    const { container } = render(<PlanWindowNote windowDays={null} />);
    expect(container.innerHTML).toBe('');
  });
});
