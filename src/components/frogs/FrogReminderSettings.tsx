'use client';

import { useEffect, useId, useState } from 'react';
import { FROG_UPGRADE_MESSAGES } from '@/lib/frogs';
import { logger } from '@/lib/logger';
import LockedNote from '@/components/frogs/LockedNote';
import { errorMessage, frogApi, type ReminderSettings } from '@/components/frogs/frog-api';
import { INPUT_CLASS, META_CLASS, PRIMARY_BUTTON_CLASS, SECTION_TITLE_CLASS, SHEET_CLASS } from '@/components/frogs/frog-styles';

const EARLIEST_TIME = '05:00';
const LATEST_TIME = '12:59';

export default function FrogReminderSettings({ allowed }: { readonly allowed: boolean }): React.ReactElement {
  const timeId = useId();
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    frogApi
      .reminder()
      .then(setSettings)
      .catch((error: unknown) => logger.warn('Could not load frog reminder', { detail: errorMessage(error) }));
  }, []);

  const save = async (next: ReminderSettings): Promise<void> => {
    setSaving(true);
    setMessage('');
    try {
      setSettings(await frogApi.saveReminder(next));
      setMessage('Guardado.');
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby={`${timeId}-title`} className={`${SHEET_CLASS} space-y-3`}>
      <h2 id={`${timeId}-title`} className={SECTION_TITLE_CLASS}>
        Recordatorio matinal
      </h2>
      <p className={META_CLASS}>Un aviso al día, a la hora que elijas, con el primer paso de tu sapo.</p>
      {!allowed && !settings?.enabled ? (
        <LockedNote message={FROG_UPGRADE_MESSAGES.reminder} />
      ) : (
        settings && (
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <label htmlFor={timeId} className="block text-meta text-ink/70">
                Hora
              </label>
              <input
                id={timeId}
                type="time"
                min={EARLIEST_TIME}
                max={LATEST_TIME}
                value={settings.time}
                onChange={(e) => setSettings({ ...settings, time: e.target.value })}
                className={`${INPUT_CLASS} w-32 tabular-nums`}
              />
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void save({ ...settings, enabled: !settings.enabled })}
              aria-pressed={settings.enabled}
              className={PRIMARY_BUTTON_CLASS}
            >
              {settings.enabled ? 'Desactivar' : 'Activar'}
            </button>
            {settings.enabled && (
              <button type="button" disabled={saving} onClick={() => void save(settings)} className="min-h-[44px] text-meta underline underline-offset-4">
                Guardar hora
              </button>
            )}
          </div>
        )
      )}
      {message && (
        <p role="status" className="text-meta">
          {message}
        </p>
      )}
    </section>
  );
}
