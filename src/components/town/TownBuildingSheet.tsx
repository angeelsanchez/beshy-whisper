'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactElement } from 'react';
import InitiativeSheet from '@/components/InitiativeSheet';
import LockedNote from '@/components/frogs/LockedNote';
import { formatMinutes } from '@/components/focus/focus-ui';
import { MAX_BUILDING_LEVEL, type BuildingId } from '@/data/town-buildings';
import type { DistrictView, SpecialView, TownView } from '@/lib/town';
import type { TownPlaque } from '@/lib/town-store';
import { buildHref, isTargetLocked } from '@/lib/build-targets';
import { fetchPlaques, formatTownDate } from '@/components/town/town-api';

interface TownBuildingSheetProps {
  readonly town: TownView;
  readonly buildingId: BuildingId;
  readonly onClose: () => void;
}

const META = 'text-meta text-ink/60';

function lockMessage(lock: 'plus' | 'pro'): string {
  return lock === 'plus'
    ? 'Con Plus se ven todos los barrios. Tu tiempo aquí ya cuenta y se guarda.'
    : 'Los edificios especiales están en Pro.';
}

function Plaques({ kind }: { readonly kind: DistrictView['kind'] }): ReactElement {
  const [plaques, setPlaques] = useState<readonly TownPlaque[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPlaques(kind).then((res) => {
      if (!active) return;
      if (res.ok && res.data) setPlaques(res.data.plaques);
      else setError(res.error);
    });
    return () => {
      active = false;
    };
  }, [kind]);

  return (
    <section aria-labelledby="town-plaques-title" className="space-y-2">
      <h3 id="town-plaques-title" className="text-sm font-medium text-ink">
        Placas
      </h3>
      {error && <p className="text-sm font-medium text-ink">{error}</p>}
      {!error && plaques === null && <p className={META}>Cargando placas...</p>}
      {plaques && plaques.length === 0 && (
        <p className={META}>Aún no hay placas. Al terminar una sesión, escribe qué has construido y quedará aquí.</p>
      )}
      {plaques && plaques.length > 0 && (
        <ul className="divide-y divide-ink/10">
          {plaques.map((p) => (
            <li key={p.id} className="py-3">
              <p className="font-reading text-reading text-ink">{p.note}</p>
              <p className={`${META} tabular-nums`}>
                {formatTownDate(p.date)} · {formatMinutes(p.minutes)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function BuildHereLink({ kind }: { readonly kind: DistrictView['kind'] }): ReactElement {
  return (
    <Link
      href={buildHref(kind)}
      className="flex min-h-[44px] w-full items-center justify-center rounded-full bg-ink px-5 text-base font-medium text-canvas transition-opacity duration-150 active:opacity-60"
    >
      Construir aquí
    </Link>
  );
}

interface DistrictDetailsProps {
  readonly district: DistrictView;
  readonly canBuild: boolean;
}

function DistrictDetails({ district, canBuild }: DistrictDetailsProps): ReactElement {
  const shownMax = Math.min(district.levelCap, MAX_BUILDING_LEVEL);
  const remaining = district.nextLevelMinutes === null ? null : district.nextLevelMinutes - district.minutes;
  const nextVisible = district.builtLevel < shownMax;
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <p className="text-sm text-ink/70">{district.districtName}</p>
        {district.lock ? null : (
          <p className="text-sm text-ink tabular-nums">
            {district.level === 0 ? 'Solar' : `Nivel ${district.level} de ${MAX_BUILDING_LEVEL}`} · {formatMinutes(district.minutes)} de foco
          </p>
        )}
        {district.milestone && !district.lock && <p className="text-sm text-ink/70">{district.milestone}</p>}
      </div>

      {district.lock && <LockedNote message={lockMessage(district.lock)} />}

      {!district.lock && district.hiddenLevels && (
        <LockedNote message={`Tu tiempo ya ha levantado el nivel ${district.builtLevel}. Tu plan muestra hasta el ${district.levelCap}; no se pierde nada.`} />
      )}

      {!district.lock && remaining !== null && nextVisible && (
        <p className={`${META} tabular-nums`}>
          El siguiente nivel llega con {formatMinutes(remaining)} más de foco aquí.
        </p>
      )}

      {district.scaffolding && !district.lock && (
        <p className="text-sm text-ink/70">
          La última sesión quedó a medias: la obra está en andamio y se retoma en la próxima. No se ha perdido nada.
        </p>
      )}

      {canBuild && <BuildHereLink kind={district.kind} />}

      <Plaques kind={district.kind} />
    </div>
  );
}

function specialProgress(special: SpecialView): string {
  if (special.metric === 'totalMinutes') return `${formatMinutes(Math.min(special.current, special.threshold))} de ${formatMinutes(special.threshold)}`;
  const unit = special.metric === 'frogsEaten' ? 'sapos' : 'días';
  return `${Math.min(special.current, special.threshold)} de ${special.threshold} ${unit}`;
}

function SpecialDetails({ special }: { readonly special: SpecialView }): ReactElement {
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink/70">Edificio especial · {special.requirement}</p>
      {special.reached && !special.lock && <p className="text-sm text-ink">{special.milestone}</p>}
      {!special.reached && <p className={`${META} tabular-nums`}>{specialProgress(special)}</p>}
      {special.lock && <LockedNote message={lockMessage(special.lock)} />}
    </div>
  );
}

export default function TownBuildingSheet({ town, buildingId, onClose }: TownBuildingSheetProps): ReactElement | null {
  const district = town.districts.find((d) => d.buildingId === buildingId);
  const special = town.specials.find((s) => s.id === buildingId);
  const title = district ? (district.lock || district.level === 0 ? district.name : district.levelName) : special?.name;
  if (!title) return null;

  return (
    <InitiativeSheet title={title} titleId="town-building-title" onClose={onClose}>
      {district ? <DistrictDetails district={district} canBuild={!isTargetLocked(town, district.kind)} /> : special ? <SpecialDetails special={special} /> : null}
    </InitiativeSheet>
  );
}
