'use client';

import { useState, useEffect } from 'react';
import { logger } from '@/lib/logger';

function RadioDot({ checked }: { readonly checked: boolean }): React.ReactElement {
  return (
    <span
      aria-hidden="true"
      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-ink"
    >
      {checked && <span className="h-2 w-2 rounded-full bg-ink" />}
    </span>
  );
}

export default function PrivacyPreferencesPanel(): React.ReactElement {
  const [defaultPostPrivacy, setDefaultPostPrivacy] = useState<'public' | 'private'>('public');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const loadPreferences = async () => {
      try {
        const response = await fetch('/api/user/settings');
        if (response.ok) {
          const data = await response.json();
          setDefaultPostPrivacy(data.defaultPostPrivacy || 'public');
        }
      } catch (error) {
        logger.error('Error loading privacy preferences', { error: String(error) });
      } finally {
        setLoading(false);
      }
    };

    loadPreferences();
  }, []);

  const handlePrivacyChange = async (newValue: 'public' | 'private') => {
    setSaving(true);
    try {
      const response = await fetch('/api/user/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ defaultPostPrivacy: newValue }),
      });

      if (response.ok) {
        setDefaultPostPrivacy(newValue);
      }
    } catch (error) {
      logger.error('Error updating privacy preferences', { error: String(error) });
    } finally {
      setSaving(false);
    }
  };

  const text = 'text-ink';
  const textMuted = 'text-ink/60';
  const bgOption = (isSelected: boolean) =>
    isSelected
      ? 'border-ink'
      : 'border-ink/20';

  if (loading) {
    return (
      <div className="space-y-4">
        <p className={textMuted}>Cargando preferencias...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className={`text-sm font-semibold mb-2 ${text}`}>
          Privacidad de whispers
        </h3>
        <p className={`text-meta mb-3 ${textMuted}`}>
          Elige la privacidad por defecto para tus nuevos whispers
        </p>

        <div role="radiogroup" aria-label="Privacidad por defecto" className="space-y-2">
          <button
            type="button"
            role="radio"
            aria-checked={defaultPostPrivacy === 'public'}
            onClick={() => handlePrivacyChange('public')}
            disabled={saving}
            className={`w-full flex items-center gap-3 p-3 rounded-lg border transition-colors ${bgOption(
              defaultPostPrivacy === 'public'
            )} ${saving ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            <RadioDot checked={defaultPostPrivacy === 'public'} />
            <div className="flex-1 text-left">
              <p className={`text-sm font-medium ${text}`}>Público</p>
              <p className={`text-meta ${textMuted}`}>
                Visible en el feed para otros usuarios
              </p>
            </div>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={defaultPostPrivacy === 'private'}
            onClick={() => handlePrivacyChange('private')}
            disabled={saving}
            className={`w-full flex items-center gap-3 p-3 rounded-lg border transition-colors ${bgOption(
              defaultPostPrivacy === 'private'
            )} ${saving ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            <RadioDot checked={defaultPostPrivacy === 'private'} />
            <div className="flex-1 text-left">
              <p className={`text-sm font-medium ${text}`}>Privado</p>
              <p className={`text-meta ${textMuted}`}>
                Solo visible para ti
              </p>
            </div>
          </button>
        </div>
      </div>

      {saving && (
        <p className={`text-meta ${textMuted}`}>Actualizando...</p>
      )}
    </div>
  );
}
