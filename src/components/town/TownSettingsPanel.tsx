'use client';

import { useState, type ReactElement } from 'react';
import LockedNote from '@/components/frogs/LockedNote';
import { DISTRICTS } from '@/data/town-buildings';
import { TOWN_NAME_MAX, TOWN_UPGRADE_MESSAGES, WEEKDAY_NAMES, townKindSchema, type TownSettingsPatch, type TownView } from '@/lib/town';
import { formatTownDate } from '@/components/town/town-api';

interface TownSettingsPanelProps {
  readonly town: TownView;
  readonly busy: boolean;
  readonly onPatch: (patch: TownSettingsPatch) => void;
  readonly onArrange: () => void;
}

const SELECT_CLASS = 'min-h-[44px] w-full rounded-lg border border-ink/10 bg-field px-3 text-base text-ink focus:border-ink focus:outline-none';
const NO_REST_DAY = 'none';
/** Lunes primero, como en un calendario español. */
const WEEK_ORDER: readonly number[] = [1, 2, 3, 4, 5, 6, 0];

interface SwitchRowProps {
  readonly label: string;
  readonly hint: string;
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly onChange: (value: boolean) => void;
}

function SwitchRow({ label, hint, checked, disabled, onChange }: SwitchRowProps): ReactElement {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <p className="text-sm text-ink">{label}</p>
        <p className="text-meta text-ink/60">{hint}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-1 h-7 w-12 shrink-0 rounded-full border border-ink transition-colors duration-150 disabled:opacity-40 ${checked ? 'bg-ink' : 'bg-transparent'}`}
      >
        <span
          aria-hidden="true"
          className={`absolute left-0.5 top-1/2 h-5 w-5 -translate-y-1/2 rounded-full transition-transform duration-150 ${checked ? 'translate-x-[1.375rem] bg-canvas' : 'translate-x-0 bg-ink'}`}
        />
      </button>
    </div>
  );
}

function NameField({ town, busy, onPatch }: Omit<TownSettingsPanelProps, 'onArrange'>): ReactElement {
  const [name, setName] = useState(town.settings.name ?? '');
  const trimmed = name.trim();
  return (
    <form
      className="space-y-2 py-3"
      onSubmit={(e) => {
        e.preventDefault();
        onPatch({ name: trimmed === '' ? null : trimmed });
      }}
    >
      <label htmlFor="town-name" className="block text-sm text-ink">
        Nombre del pueblo
      </label>
      <div className="flex gap-2">
        <input
          id="town-name"
          value={name}
          maxLength={TOWN_NAME_MAX}
          onChange={(e) => setName(e.target.value)}
          placeholder="Tu pueblo"
          className={SELECT_CLASS}
        />
        <button
          type="submit"
          disabled={busy || trimmed === (town.settings.name ?? '')}
          className="inline-flex min-h-[44px] shrink-0 items-center rounded-full bg-ink px-4 text-sm font-medium text-canvas active:opacity-60 disabled:opacity-40"
        >
          Guardar
        </button>
      </div>
    </form>
  );
}

export default function TownSettingsPanel({ town, busy, onPatch, onArrange }: TownSettingsPanelProps): ReactElement {
  const { settings, limits } = town;
  return (
    <section aria-labelledby="town-settings-title" className="rounded-xl bg-field p-4 text-ink">
      <h2 id="town-settings-title" className="text-heading font-semibold">
        Ajustes del pueblo
      </h2>
      <div className="divide-y divide-ink/10">
        <SwitchRow
          label="Modo papel"
          hint="Oculta el pueblo en toda la app. Tu tiempo sigue contando."
          checked={settings.paperMode}
          disabled={busy}
          onChange={(paperMode) => onPatch({ paperMode })}
        />
        <SwitchRow
          label="Visitas"
          hint="Tus amigos con follow mutuo pueden ver tu pueblo y dejarte una nota."
          checked={settings.visitsEnabled}
          disabled={busy}
          onChange={(visitsEnabled) => onPatch({ visitsEnabled })}
        />
        <div className="space-y-2 py-3">
          <label htmlFor="town-rest-day" className="block text-sm text-ink">
            Día de descanso
          </label>
          <select
            id="town-rest-day"
            value={settings.restWeekday === null ? NO_REST_DAY : String(settings.restWeekday)}
            disabled={busy}
            onChange={(e) => onPatch({ restWeekday: e.target.value === NO_REST_DAY ? null : Number(e.target.value) })}
            className={SELECT_CLASS}
          >
            <option value={NO_REST_DAY}>Ninguno</option>
            {WEEK_ORDER.map((day) => (
              <option key={day} value={day}>
                {WEEKDAY_NAMES[day].charAt(0).toUpperCase() + WEEKDAY_NAMES[day].slice(1)}
              </option>
            ))}
          </select>
          <p className="text-meta text-ink/60">Ese día el pueblo descansa contigo. Nada se marchita.</p>
        </div>
        {!limits.allDistricts && (
          <div className="space-y-2 py-3">
            <label htmlFor="town-base-district" className="block text-sm text-ink">
              Tu barrio
            </label>
            <select
              id="town-base-district"
              value={settings.baseDistrict}
              disabled={busy || settings.baseDistrictChangeAvailableAt !== null}
              onChange={(e) => {
                const parsed = townKindSchema.safeParse(e.target.value);
                if (parsed.success) onPatch({ baseDistrict: parsed.data });
              }}
              className={SELECT_CLASS}
            >
              {DISTRICTS.map((d) => (
                <option key={d.kind} value={d.kind}>
                  {d.districtName}
                </option>
              ))}
            </select>
            <p className="text-meta text-ink/60">
              {settings.baseDistrictChangeAvailableAt
                ? `Podrás cambiarlo a partir del ${formatTownDate(settings.baseDistrictChangeAvailableAt)}.`
                : 'En Base se ve un barrio. Puedes cambiarlo una vez por semana.'}
            </p>
            <LockedNote message="Con Plus se ven todos los barrios." />
          </div>
        )}
        {limits.customName ? (
          <NameField town={town} busy={busy} onPatch={onPatch} />
        ) : (
          <div className="py-3">
            <LockedNote message={TOWN_UPGRADE_MESSAGES.name} />
          </div>
        )}
        <div className="py-3">
          {limits.customLayout ? (
            <button
              type="button"
              onClick={onArrange}
              disabled={busy}
              className="inline-flex min-h-[44px] items-center rounded-full border border-ink px-4 text-sm font-medium text-ink active:opacity-60 disabled:opacity-40"
            >
              Colocar edificios
            </button>
          ) : (
            <LockedNote message={TOWN_UPGRADE_MESSAGES.layout} />
          )}
        </div>
      </div>
    </section>
  );
}
