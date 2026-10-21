'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { CircleAlert, Mail, ZoomIn, ZoomOut } from 'lucide-react';
import UpgradePrompt from '@/components/UpgradePrompt';
import { formatMinutes } from '@/components/focus/focus-ui';
import { DEFAULT_LAYOUT, LEVEL_THRESHOLD_MINUTES, type BuildingId } from '@/data/town-buildings';
import { DEFAULT_TOWN_TITLE, TOWN_DAILY_CAP_MINUTES, isRestDay, moveBuilding, type TownScene, type TownSettingsPatch, type TownView as TownData } from '@/lib/town';
import { logger } from '@/lib/logger';
import TownMap from '@/components/town/TownMap';
import TownList from '@/components/town/TownList';
import TownBuildingSheet from '@/components/town/TownBuildingSheet';
import TownMailbox from '@/components/town/TownMailbox';
import TownSettingsPanel from '@/components/town/TownSettingsPanel';
import TownPieceSheet from '@/components/town/TownPieceSheet';
import { fetchPieces, fetchTown, patchTownSettings } from '@/components/town/town-api';
import type { DistrictPieces, TownPiece } from '@/lib/town-pieces';

const SEEN_LEVELS_KEY = 'beshy-town-seen-levels';
/** Por debajo de la primera hora (ningún edificio aún en pie) se explica cómo crece el pueblo. */
const LITTLE_PROGRESS_MINUTES = LEVEL_THRESHOLD_MINUTES[0];
const HOW_IT_GROWS: readonly string[] = [
  'Elige qué construir.',
  'Concéntrate sin el móvil.',
  'Cada sesión deja una pieza junto a su edificio, más grande cuanto más dura.',
  'Cada hora hace crecer el edificio; los sapos plantan árboles y los hábitos añaden detalles.',
];
const TAB_CLASS = 'min-h-[44px] border-b-2 px-1 text-sm transition-colors duration-150';

type Layout = Readonly<Record<BuildingId, number>>;

interface ArrangeState {
  readonly layout: Layout;
  readonly selected: BuildingId | null;
}

function readSeenLevels(): Record<string, number> | null {
  try {
    const raw = globalThis.localStorage?.getItem(SEEN_LEVELS_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : null;
  } catch {
    return null;
  }
}

/** Edificios que han subido de nivel desde la última visita (para un fundido suave, una sola vez). */
function takeFreshBuildings(scene: TownScene): ReadonlySet<BuildingId> {
  const seen = readSeenLevels();
  const current = Object.fromEntries(scene.buildings.map((b) => [b.id, b.state === 'built' ? b.level : 0]));
  try {
    globalThis.localStorage?.setItem(SEEN_LEVELS_KEY, JSON.stringify(current));
  } catch {
    logger.warn('Could not store seen town levels');
  }
  if (!seen) return new Set();
  return new Set(scene.buildings.filter((b) => (current[b.id] ?? 0) > (seen[b.id] ?? 0)).map((b) => b.id));
}

function withLayout(scene: TownScene, layout: Layout): TownScene {
  return { ...scene, buildings: scene.buildings.map((b) => ({ ...b, slot: layout[b.id] })) };
}

function summary(town: TownData): string {
  const parts = [`${formatMinutes(town.totals.minutes)} de foco`];
  if (town.totals.focusDays > 0) parts.push(`${town.totals.focusDays} ${town.totals.focusDays === 1 ? 'día' : 'días'} con foco`);
  if (town.totals.frogsEaten > 0) parts.push(`${town.totals.frogsEaten} ${town.totals.frogsEaten === 1 ? 'sapo' : 'sapos'}`);
  if (town.totals.habitCompletions > 0) parts.push(habitsCompletedLabel(town.totals.habitCompletions));
  return parts.join(' · ');
}

function HowItGrows(): ReactElement {
  return (
    <div className="space-y-3">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-ink/70">
        {HOW_IT_GROWS.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <Link
        href="/focus"
        className="inline-flex min-h-[44px] items-center rounded-full bg-ink px-5 text-sm font-medium text-canvas transition-opacity duration-150 active:opacity-60"
      >
        Empezar a construir
      </Link>
    </div>
  );
}

function PaperMode({ busy, onShow }: { readonly busy: boolean; readonly onShow: () => void }): ReactElement {
  return (
    <section className="space-y-3 rounded-xl bg-field p-4 text-ink">
      <h1 className="text-title font-semibold">Modo papel</h1>
      <p className="text-sm text-ink/70">El pueblo está oculto. Tu tiempo de foco, tus sapos y tus hábitos siguen contando igual.</p>
      <button
        type="button"
        disabled={busy}
        onClick={onShow}
        className="inline-flex min-h-[44px] items-center rounded-full bg-ink px-5 text-sm font-medium text-canvas active:opacity-60 disabled:opacity-40"
      >
        Mostrar el pueblo
      </button>
    </section>
  );
}

function habitsCompletedLabel(count: number): string {
  return count === 1 ? '1 hábito cumplido' : `${count} hábitos cumplidos`;
}

export default function TownView(): ReactElement {
  const [town, setTown] = useState<TownData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [upgrade, setUpgrade] = useState<string | null>(null);
  const [view, setView] = useState<'map' | 'list'>('map');
  const [zoomed, setZoomed] = useState(false);
  const [selected, setSelected] = useState<BuildingId | null>(null);
  const [mailboxOpen, setMailboxOpen] = useState(false);
  const [arranging, setArranging] = useState<ArrangeState | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<BuildingId>>(new Set());
  const [pieces, setPieces] = useState<readonly DistrictPieces[] | undefined>(undefined);
  const [piece, setPiece] = useState<TownPiece | null>(null);

  useEffect(() => {
    // Sin piezas el pueblo se ve igual (solo los edificios): un fallo aquí no es un error de pantalla.
    void fetchPieces().then((res) => {
      if (res.ok && res.data) setPieces(res.data.districts);
      else logger.warn('Could not load town pieces', { status: res.status });
    });
    void fetchTown().then((res) => {
      setLoading(false);
      if (!res.ok || !res.data) {
        setError(res.error);
        return;
      }
      setTown(res.data.town);
      setFresh(takeFreshBuildings(res.data.town.scene));
    });
  }, []);

  const patch = useCallback(async (body: TownSettingsPatch): Promise<boolean> => {
    setBusy(true);
    const res = await patchTownSettings(body);
    setBusy(false);
    if (res.upgradeRequired) {
      setUpgrade(res.error);
      return false;
    }
    if (!res.ok || !res.data) {
      setError(res.error);
      return false;
    }
    setError(null);
    setTown(res.data.town);
    return true;
  }, []);

  const scene = useMemo(() => (town ? (arranging ? withLayout(town.scene, arranging.layout) : town.scene) : null), [town, arranging]);

  if (loading) return <p className="py-12 text-center text-sm text-ink/70">Cargando tu pueblo...</p>;
  if (!town || !scene) {
    return (
      <p role="alert" className="flex items-center gap-2 py-12 text-sm font-medium text-ink">
        <CircleAlert className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
        {error ?? 'No se pudo cargar el pueblo'}
      </p>
    );
  }

  if (town.settings.paperMode) return <PaperMode busy={busy} onShow={() => void patch({ paperMode: false })} />;

  const onSlot = (slot: number): void => {
    if (!arranging) return;
    if (arranging.selected) {
      setArranging({ layout: moveBuilding(arranging.layout, arranging.selected, slot), selected: null });
      return;
    }
    const occupant = scene.buildings.find((b) => b.slot === slot);
    if (occupant) setArranging({ ...arranging, selected: occupant.id });
  };

  const saveLayout = async (): Promise<void> => {
    if (arranging && (await patch({ layout: arranging.layout }))) setArranging(null);
  };

  const title = town.name ?? DEFAULT_TOWN_TITLE;
  const littleProgress = town.totals.minutes < LITTLE_PROGRESS_MINUTES;

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <h1 className="text-title font-semibold text-ink">{title}</h1>
        <p className="text-meta text-ink/60 tabular-nums">{summary(town)}</p>
        {isRestDay(town.settings.restWeekday, new Date()) && (
          <p className="text-sm text-ink/70">Hoy es tu día de descanso. El pueblo descansa contigo; nada se marchita.</p>
        )}
      </header>

      {error && (
        <p role="alert" className="flex items-center gap-2 text-sm font-medium text-ink">
          <CircleAlert className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          {error}
        </p>
      )}

      {littleProgress && (
        <section aria-labelledby="town-how-title" className="space-y-2 rounded-xl bg-field p-4">
          <h2 id="town-how-title" className="text-heading font-semibold text-ink">
            Cómo se construye
          </h2>
          <HowItGrows />
        </section>
      )}

      <section className="rounded-xl bg-field p-3 text-ink">
        <div className="flex items-center justify-between gap-2 px-1">
          <div role="tablist" aria-label="Cómo ver el pueblo" className="flex gap-4">
            {(['map', 'list'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className={`${TAB_CLASS} ${view === v ? 'border-ink text-ink' : 'border-transparent text-ink/60'}`}
              >
                {v === 'map' ? 'Dibujo' : 'Lista'}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            {view === 'map' && (
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                aria-label={zoomed ? 'Alejar' : 'Acercar'}
                className="flex h-11 w-11 items-center justify-center text-ink active:opacity-60"
              >
                {zoomed ? <ZoomOut className="h-5 w-5" strokeWidth={1.5} /> : <ZoomIn className="h-5 w-5" strokeWidth={1.5} />}
              </button>
            )}
            <button
              type="button"
              onClick={() => setMailboxOpen(true)}
              aria-label="Abrir el buzón"
              className="flex h-11 w-11 items-center justify-center text-ink active:opacity-60"
            >
              <Mail className="h-5 w-5" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {arranging && (
          <p className="px-1 pt-2 text-sm text-ink/70" aria-live="polite">
            {arranging.selected ? 'Toca la parcela a la que quieres moverlo.' : 'Toca un edificio para moverlo.'}
          </p>
        )}

        {view === 'map' ? (
          <TownMap
            scene={scene}
            label={`Mapa de ${title}`}
            onSelect={setSelected}
            onMailbox={() => setMailboxOpen(true)}
            fresh={fresh}
            arrange={arranging ? { selected: arranging.selected, onSlot } : null}
            zoomed={zoomed}
            pieces={pieces}
            onPiece={setPiece}
          />
        ) : (
          <div className="px-1">
            <TownList scene={scene} town={town} onSelect={setSelected} pieces={pieces} onPiece={setPiece} />
          </div>
        )}

        {arranging && (
          <div className="flex flex-wrap gap-3 px-1 pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveLayout()}
              className="inline-flex min-h-[44px] items-center rounded-full bg-ink px-5 text-sm font-medium text-canvas active:opacity-60 disabled:opacity-40"
            >
              Guardar posiciones
            </button>
            <button type="button" onClick={() => setArranging({ layout: DEFAULT_LAYOUT, selected: null })} className="min-h-[44px] text-sm text-ink underline-offset-4 active:opacity-60">
              Como al principio
            </button>
            <button type="button" onClick={() => setArranging(null)} className="min-h-[44px] text-sm text-ink/70 active:opacity-60">
              Cancelar
            </button>
          </div>
        )}
      </section>

      {!littleProgress && (
        <details className="rounded-xl bg-field px-4">
          <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-ink">¿Cómo crece?</summary>
          <div className="pb-4">
            <HowItGrows />
          </div>
        </details>
      )}

      <p className="text-meta text-ink/60">
        Crece solo con foco real terminado, hasta {formatMinutes(TOWN_DAILY_CAP_MINUTES)} al día. Abandonar deja la pieza en andamio; nunca se destruye nada.
        {town.nextDetail && ` Próximo detalle: ${town.nextDetail.label.toLowerCase()} (al llegar a ${habitsCompletedLabel(town.nextDetail.threshold)}).`}
      </p>

      <TownSettingsPanel
        town={town}
        busy={busy}
        onPatch={(body) => void patch(body)}
        onArrange={() => {
          setView('map');
          setArranging({ layout: town.settings.layout, selected: null });
        }}
      />

      {selected && !arranging && <TownBuildingSheet town={town} buildingId={selected} onClose={() => setSelected(null)} />}
      {piece && <TownPieceSheet piece={piece} onClose={() => setPiece(null)} />}
      {mailboxOpen && <TownMailbox onClose={() => setMailboxOpen(false)} />}
      <UpgradePrompt open={upgrade !== null} onClose={() => setUpgrade(null)} message={upgrade ?? undefined} />
    </div>
  );
}
