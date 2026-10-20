import Link from 'next/link';
import type { ReactElement } from 'react';
import { ChevronRight } from 'lucide-react';
import { formatMinutes } from '@/components/focus/focus-ui';
import { BUILDING_NAMES, type SceneBuilding, type TownScene, type TownView } from '@/lib/town';
import type { BuildingId } from '@/data/town-buildings';
import { PLAN_LABELS, PRICING_PATH } from '@/lib/upgrade';

interface TownListProps {
  readonly scene: TownScene;
  /** Solo para el dueño: añade horas y estados de plan. */
  readonly town?: TownView;
  readonly onSelect?: (id: BuildingId) => void;
}

function ownerMeta(b: SceneBuilding, town: TownView | undefined): string | null {
  const district = town?.districts.find((d) => d.buildingId === b.id);
  if (district) return district.lock ? null : `${formatMinutes(district.minutes)} de foco`;
  const special = town?.specials.find((s) => s.id === b.id);
  return special && !special.reached ? special.requirement : null;
}

export default function TownList({ scene, town, onSelect }: TownListProps): ReactElement {
  const trees = scene.trees.length;
  return (
    <div className="space-y-4">
      <ul className="divide-y divide-ink/10" aria-label="Edificios del pueblo">
        {scene.buildings.map((b) => {
          const meta = ownerMeta(b, town);
          const body = (
            <>
              <span className="block text-sm text-ink">{b.label}</span>
              {meta && <span className="block text-meta text-ink/60 tabular-nums">{meta}</span>}
            </>
          );
          return (
            <li key={b.id} className="flex items-center justify-between gap-3 py-3">
              {onSelect ? (
                <button type="button" onClick={() => onSelect(b.id)} className="flex min-h-[44px] flex-1 items-center justify-between gap-3 text-left active:opacity-60">
                  <span>{body}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-ink/60" strokeWidth={1.5} aria-hidden="true" />
                </button>
              ) : (
                <span className="flex-1">{body}</span>
              )}
              {town && b.lock && (
                <Link
                  href={PRICING_PATH}
                  aria-label={`${BUILDING_NAMES[b.id]}: ver plan ${PLAN_LABELS[b.lock]}`}
                  className="inline-flex min-h-[44px] items-center rounded-full border border-ink/10 px-3 text-meta font-medium text-ink"
                >
                  {PLAN_LABELS[b.lock]}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      <div className="space-y-1 text-sm text-ink/70">
        <p>{trees === 0 ? 'Aún no hay árboles: cada sapo comido planta uno.' : trees === 1 ? 'Un árbol plantado por un sapo comido.' : `${trees} árboles plantados por sapos comidos.`}</p>
        {scene.details.length > 0 && <p>Detalles por hábitos cumplidos: {scene.details.map((d) => d.label.toLowerCase()).join(', ')}.</p>}
      </div>
    </div>
  );
}
