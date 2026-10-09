'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Square } from 'lucide-react';
import { useTimer } from '@/hooks/useTimer';
import { logger } from '@/lib/logger';
import { getTodayDate } from '@/utils/date-helpers';

function getTimerDestination(habitId: string): string {
  if (habitId.startsWith('init-')) {
    return `/initiatives/${habitId.slice(5)}`;
  }
  return '/habits';
}

function formatElapsed(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

async function saveTimerMinutes(timerId: string, minutes: number): Promise<boolean> {
  if (minutes <= 0) return true;

  const isInitiative = timerId.startsWith('init-');

  try {
    if (isInitiative) {
      const initiativeId = timerId.slice(5);
      const res = await fetch(`/api/initiatives/${initiativeId}/checkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: minutes }),
      });
      return res.ok;
    } else {
      const res = await fetch('/api/habits/log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ habitId: timerId, date: getTodayDate(), value: minutes }),
      });
      return res.ok;
    }
  } catch (error) {
    logger.error('Error saving timer minutes', { timerId, minutes, error });
    return false;
  }
}

export default function FloatingTimer(): React.ReactElement | null {
  const router = useRouter();
  const { activeTimer, elapsedSeconds, stop } = useTimer();
  const [visible, setVisible] = useState(false);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (activeTimer) {
      setVisible(true);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setShow(true));
      });
    } else {
      setShow(false);
      const timeout = setTimeout(() => setVisible(false), 300);
      return () => clearTimeout(timeout);
    }
  }, [activeTimer]);

  const handleNavigate = useCallback((): void => {
    if (!activeTimer) return;
    router.push(getTimerDestination(activeTimer.habitId));
  }, [activeTimer, router]);

  const handleStop = useCallback(async (e: React.MouseEvent): Promise<void> => {
    e.stopPropagation();
    if (!activeTimer || saving) return;

    setSaving(true);
    const minutes = stop();
    const success = await saveTimerMinutes(activeTimer.habitId, minutes);

    if (success) {
      globalThis.dispatchEvent(new Event('habits-changed'));
    }
    setSaving(false);
  }, [activeTimer, saving, stop]);

  if (!visible) return null;

  const isInitiative = activeTimer?.habitId.startsWith('init-');

  return (
    <div
      style={{ top: 'calc(env(safe-area-inset-top, 0px) + 0.5rem)' }}
      className={`fixed left-1/2 z-[45] flex -translate-x-1/2 items-center gap-1 rounded-full bg-ink text-canvas transition-[opacity,transform] duration-200 ${
        show ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0'
      }`}
    >
      <button
        onClick={handleNavigate}
        aria-label={`Timer activo: ${formatElapsed(elapsedSeconds)}. Pulsa para ${isInitiative ? 'ir a la iniciativa' : 'ir a hábitos'}`}
        className="flex cursor-pointer items-center gap-2 py-2 pl-3 pr-2 transition-opacity duration-150 active:opacity-60"
      >
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-canvas" />
        <span className="text-sm font-medium tabular-nums">
          {formatElapsed(elapsedSeconds)}
        </span>
      </button>
      <button
        onClick={handleStop}
        disabled={saving}
        aria-label="Detener y guardar timer"
        className={`mr-1 rounded-full p-2 transition-opacity duration-150 ${
          saving ? 'cursor-not-allowed opacity-50' : 'active:opacity-60'
        }`}
      >
        <Square size={18} strokeWidth={1.5} fill="currentColor" aria-hidden="true" />
      </button>
    </div>
  );
}
