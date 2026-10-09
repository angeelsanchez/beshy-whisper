'use client';

import { Sunrise, Sun, Moon, type LucideIcon } from 'lucide-react';
import { useReminderSlot } from '@/hooks/useReminderSlot';
import { REMINDER_SLOTS, REMINDER_SLOT_CONFIG, type ReminderSlot } from '@/lib/reminder-slot';

const SLOT_ICONS: Readonly<Record<ReminderSlot, LucideIcon>> = {
  morning: Sunrise,
  afternoon: Sun,
  night: Moon,
};

export default function ReminderSlotSelector() {
  const { slot, loading, saving, error, changeSlot } = useReminderSlot();

  const textColor = 'text-ink';
  const mutedColor = 'text-ink/60';

  return (
    <div className="rounded-lg px-4 py-3 bg-ink/5">
      <p className={`text-sm font-semibold ${textColor}`}>Tu momento para escribir</p>
      <p className={`text-xs mb-3 ${mutedColor}`}>
        Un solo recordatorio al día, a la hora que elijas, y solo si aún no has escrito.
      </p>
      <div role="radiogroup" aria-label="Franja del recordatorio diario" className="grid grid-cols-3 gap-2">
        {REMINDER_SLOTS.map(option => {
          const Icon = SLOT_ICONS[option];
          const config = REMINDER_SLOT_CONFIG[option];
          const selected = option === slot;
          const selectedClasses = 'bg-ink text-canvas border-ink';
          const idleClasses = 'border-ink/20 text-ink';
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={loading || saving}
              onClick={() => { if (!selected) void changeSlot(option); }}
              className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-xs transition-colors disabled:opacity-60 ${
                selected ? selectedClasses : idleClasses
              }`}
            >
              <Icon className="w-4 h-4" strokeWidth={2} />
              <span className="font-medium">{config.label}</span>
              <span className="opacity-70">{config.time}</span>
            </button>
          );
        })}
      </div>
      {error && <p className="text-xs text-red-500 mt-2">{error}</p>}
    </div>
  );
}
