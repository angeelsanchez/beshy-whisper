'use client';

import { CircleAlert, Loader2 } from 'lucide-react';
import { useNotificationPreferences } from '@/hooks/useNotificationPreferences';
import { NOTIFICATION_CATEGORIES } from '@/types/notification-preferences';
import ReminderSlotSelector from '@/components/ReminderSlotSelector';
import type { NotificationType } from '@/types/notification-preferences';

interface ToggleSwitchProps {
  readonly enabled: boolean;
  readonly onChange: () => void;
  readonly disabled: boolean;
  readonly indeterminate?: boolean;
}

function ToggleSwitch({ enabled, onChange, disabled, indeterminate }: ToggleSwitchProps) {

  const trackColor = enabled
    ? 'bg-ink'
    : indeterminate
      ? 'bg-ink/60'
      : 'bg-ink/20';

  const thumbColor = enabled || indeterminate
    ? 'bg-canvas'
    : 'bg-ink/60';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={indeterminate ? 'mixed' : enabled}
      onClick={onChange}
      disabled={disabled}
      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${trackColor} ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full transition-transform duration-200 mt-0.5 ${thumbColor} ${
          enabled || indeterminate ? 'translate-x-[22px]' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

export default function NotificationPreferencesPanel() {
  const {
    loading,
    saving,
    error,
    isEnabled,
    updatePreference,
    isCategoryFullyEnabled,
    isCategoryPartiallyEnabled,
    toggleCategory,
  } = useNotificationPreferences();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2
          className="w-5 h-5 animate-spin text-ink"
          strokeWidth={1.5}
        />
      </div>
    );
  }

  return (
    <div className="w-full space-y-2">
      {error && (
        <p role="alert" className="flex items-center justify-center gap-1.5 text-sm font-medium text-ink">
          <CircleAlert className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          {error}
        </p>
      )}

      <ReminderSlotSelector />

      {NOTIFICATION_CATEGORIES.map(category => {
        const fullyEnabled = isCategoryFullyEnabled(category.id);
        const partial = isCategoryPartiallyEnabled(category.id);

        return (
          <div
            key={category.id}
            className="border-b border-ink/10 pb-2"
          >
            <div className="flex items-center justify-between py-3">
              <div className="flex items-center gap-2.5">
                <div>
                  <p className="text-sm font-semibold text-ink">
                    {category.label}
                  </p>
                  <p className="text-meta text-ink/70">
                    {category.description}
                  </p>
                </div>
              </div>
              <ToggleSwitch
                enabled={fullyEnabled}
                indeterminate={partial}
                onChange={() => toggleCategory(category.id)}
                disabled={saving}
              />
            </div>

            <div>
              {category.types.map(notifType => (
                <div
                  key={notifType.type}
                  className="flex items-center justify-between py-2.5 pl-4"
                >
                  <div className="pr-3">
                    <p className="text-sm text-ink">
                      {notifType.label}
                    </p>
                    <p className="text-meta text-ink/70">
                      {notifType.description}
                    </p>
                  </div>
                  <ToggleSwitch
                    enabled={isEnabled(notifType.type as NotificationType)}
                    onChange={() =>
                      updatePreference(
                        notifType.type as NotificationType,
                        !isEnabled(notifType.type as NotificationType)
                      )
                    }
                    disabled={saving}
                  />
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
