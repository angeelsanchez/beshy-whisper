import Link from 'next/link';
import type { ReactElement } from 'react';
import { ChevronRight } from 'lucide-react';
import { formatMinutes } from '@/components/focus/focus-ui';
import { BUILDING_NAMES, DISTRICT_BY_KIND, type SceneBuilding, type TownScene, type TownView } from '@/lib/town';
import { pieceLabel, type DistrictPieces, type TownPiece } from '@/lib/town-pieces';
import { formatTownDate } from '@/components/town/town-api';
import type { BuildingId } from '@/data/town-buildings';
import { PLAN_LABELS, PRICING_PATH } from '@/lib/upgrade';

interface TownListProps {
  readonly scene: TownScene;
  /** Solo para el dueño: añade horas y estados de plan. */
  readonly town?: TownView;
  readonly onSelect?: (id: BuildingId) => void;
  readonly pieces?: readonly DistrictPieces[];
  /** Solo el dueño: abre la placa de una pieza. */
  readonly onPiece?: (piece: TownPiece) => void;
}

function countPieces(count: number): string {
  return count === 1 ? '1 pieza' : `${count} piezas`;
}

function pieceLine(piece: TownPiece): string {
  const parts = [pieceLabel(piece)];
  if (piece.minutes !== undefined) parts.push(formatMinutes(piece.minutes));
  parts.push(formatTownDate(piece.date));
  return parts.join(' · ');
}

function PieceItem({ piece, onPiece }: { readonly piece: TownPiece; readonly onPiece?: (piece: TownPiece) => void }): ReactElement {
  const line = <span className="block text-sm tabular-nums text-ink">{pieceLine(piece)}</span>;
  if (!piece.hasNote || !onPiece) return <li className="py-2">{line}</li>;
  return (
    <li>
      <button type="button" onClick={() => onPiece(piece)} className="flex min-h-[44px] w-full items-center justify-between gap-3 py-2 text-left active:opacity-60">
        <span>
          {line}
          <span className="block text-meta text-ink/60">Con placa</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-ink/60" strokeWidth={1.5} aria-hidden="true" />
      </button>
    </li>
  );
}

function DistrictPieceList({ district, onPiece }: { readonly district: DistrictPieces; readonly onPiece?: (piece: TownPiece) => void }): ReactElement {
  const name = BUILDING_NAMES[DISTRICT_BY_KIND[district.kind].buildingId];
  if (district.lock) {
    return <p className="py-2 text-sm text-ink/70">{name}: {countPieces(district.total)} guardadas. Con Plus se ven en tu pueblo.</p>;
  }
  return (
    <details className="py-1">
      <summary className="flex min-h-[44px] cursor-pointer items-center text-sm text-ink">
        {name} · {countPieces(district.total)}
      </summary>
      <ul className="divide-y divide-ink/10 pl-3" aria-label={`Piezas de ${name.toLowerCase()}`}>
        {district.pieces.map((piece) => (
          <PieceItem key={piece.id} piece={piece} onPiece={onPiece} />
        ))}
      </ul>
      {district.older > 0 && <p className="pl-3 pt-1 text-meta text-ink/60">Y {countPieces(district.older)} más antiguas en la manzana.</p>}
    </details>
  );
}

function PiecesSection({ pieces, onPiece }: { readonly pieces: readonly DistrictPieces[]; readonly onPiece?: (piece: TownPiece) => void }): ReactElement {
  const withPieces = pieces.filter((d) => d.total > 0);
  return (
    <section aria-labelledby="town-pieces-title" className="space-y-1">
      <h2 id="town-pieces-title" className="text-sm font-medium text-ink">
        Piezas
      </h2>
      {withPieces.length === 0 ? (
        <p className="text-sm text-ink/70">Aún no hay piezas: cada sesión de foco deja una junto a su edificio.</p>
      ) : (
        <div className="divide-y divide-ink/10">
          {withPieces.map((district) => (
            <DistrictPieceList key={district.kind} district={district} onPiece={onPiece} />
          ))}
        </div>
      )}
    </section>
  );
}

function ownerMeta(b: SceneBuilding, town: TownView | undefined): string | null {
  const district = town?.districts.find((d) => d.buildingId === b.id);
  if (district) return district.lock ? null : `${formatMinutes(district.minutes)} de foco`;
  const special = town?.specials.find((s) => s.id === b.id);
  return special && !special.reached ? special.requirement : null;
}

export default function TownList({ scene, town, onSelect, pieces, onPiece }: TownListProps): ReactElement {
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
      {pieces && <PiecesSection pieces={pieces} onPiece={onPiece} />}
      <div className="space-y-1 text-sm text-ink/70">
        <p>{trees === 0 ? 'Aún no hay árboles: cada sapo comido planta uno.' : trees === 1 ? 'Un árbol plantado por un sapo comido.' : `${trees} árboles plantados por sapos comidos.`}</p>
        {scene.details.length > 0 && <p>Detalles por hábitos cumplidos: {scene.details.map((d) => d.label.toLowerCase()).join(', ')}.</p>}
      </div>
    </div>
  );
}
