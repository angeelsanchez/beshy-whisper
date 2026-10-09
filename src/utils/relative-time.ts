const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const RELATIVE_DAYS_LIMIT = 7;

export function formatRelativeTime(dateString: string, now: Date = new Date()): string {
  const date = new Date(dateString);
  const minutes = Math.floor((now.getTime() - date.getTime()) / MS_PER_MINUTE);

  if (minutes < 1) return 'ahora';
  if (minutes < MINUTES_PER_HOUR) return `hace ${minutes} min`;

  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  if (hours < HOURS_PER_DAY) return `hace ${hours} h`;

  const days = Math.floor(hours / HOURS_PER_DAY);
  if (days < RELATIVE_DAYS_LIMIT) return `hace ${days} ${days === 1 ? 'día' : 'días'}`;

  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}
