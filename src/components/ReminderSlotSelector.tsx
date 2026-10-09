'use client';

import { CircleAlert } from 'lucide-react';
import { useReminderSlot } from '@/hooks/useReminderSlot';
import { REMINDER_SLOTS, REMINDER_SLOT_CONFIG } from '@/lib/reminder-slot';

export default function ReminderSlotSelector() {
  const { slot, loading, saving, error, changeSlot } = useReminderSlot();

  const textColor = 'text-ink';
  const mutedColor = 'text-ink/70';

  return (
    <div className="py-3">
      <p className={`text-sm font-semibold ${textColor}`}>Tu momento para escribir</p>
      <p className={`text-meta mb-3 ${mutedColor}`}>
        Un solo recordatorio al día, a la hora que elijas, y solo si aún no has escrito.
      </p>
      <div role="radiogroup" aria-label="Franja del recordatorio diario" className="grid grid-cols-3 gap-2">
        {REMINDER_SLOTS.map(option => {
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
              className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-meta transition-colors disabled:opacity-60 ${
                selected ? selectedClasses : idleClasses
              }`}
            >
              <span className="font-medium">{config.label}</span>
              <span className="tabular-nums">{config.time}</span>
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="flex items-center gap-1.5 text-meta font-medium text-ink mt-2">
          <CircleAlert className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          {error}
        </p>
      )}
    </div>
  );
}
