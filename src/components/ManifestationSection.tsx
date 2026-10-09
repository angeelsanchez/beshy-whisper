'use client';

import { useState, useEffect, useCallback } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import ManifestationCard from '@/components/ManifestationCard';
import type { Manifestation, FulfilledManifestation } from '@/hooks/useManifestations';

interface ManifestationSectionProps {
  readonly isDay: boolean;
  readonly userId: string;
  readonly onSelectionChange: (selectedIds: string[]) => void;
  readonly onFulfilled?: (manifestation: FulfilledManifestation) => void;
}

export default function ManifestationSection({
  userId,
  onSelectionChange,
  onFulfilled,
}: ManifestationSectionProps): React.ReactElement | null {
  const [manifestations, setManifestations] = useState<Manifestation[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newContent, setNewContent] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return;
    }

    const fetchManifestations = async () => {
      try {
        const res = await fetch('/api/manifestations');
        if (!res.ok) {
          setLoading(false);
          return;
        }

        const data = await res.json();
        setManifestations(data.manifestations ?? []);

        const notReaffirmedTodayIds = new Set<string>(
          (data.manifestations ?? [])
            .filter((m: Manifestation) => !m.reaffirmedToday)
            .map((m: Manifestation) => m.id)
        );
        setSelectedIds(notReaffirmedTodayIds);
      } catch {
        // silently fail
      } finally {
        setLoading(false);
      }
    };

    fetchManifestations();
  }, [userId]);

  useEffect(() => {
    onSelectionChange(Array.from(selectedIds));
  }, [selectedIds, onSelectionChange]);

  const toggleManifestation = (id: string): void => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleCreate = useCallback(async () => {
    if (!newContent.trim() || creating) return;

    setCreating(true);
    try {
      const res = await fetch('/api/manifestations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: newContent.trim() }),
      });

      if (res.ok) {
        const data = await res.json();
        setManifestations((prev) => [data.manifestation, ...prev]);
        setSelectedIds((prev) => new Set([...prev, data.manifestation.id]));
        setNewContent('');
        setShowCreateForm(false);
      }
    } catch {
      // silently fail
    } finally {
      setCreating(false);
    }
  }, [newContent, creating]);

  const handleFulfill = useCallback(
    async (id: string) => {
      try {
        const res = await fetch('/api/manifestations/fulfill', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ manifestationId: id }),
        });

        if (res.ok) {
          const data = await res.json();
          setManifestations((prev) => prev.filter((m) => m.id !== id));
          setSelectedIds((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
          onFulfilled?.(data.manifestation);
        }
      } catch {
        // silently fail
      }
    },
    [onFulfilled]
  );

  const handleDelete = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/manifestations/${id}`, {
        method: 'DELETE',
      });

      if (res.ok) {
        setManifestations((prev) => prev.filter((m) => m.id !== id));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }
    } catch {
      // silently fail
    }
  }, []);

  if (loading) return null;

  const selectedCount = selectedIds.size;

  return (
    <div className="mb-4">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex items-center gap-2 w-full min-h-[44px] text-meta text-ink/70 transition-opacity hover:text-ink active:opacity-60"
      >
        <span className="flex-1 text-left">
          Mis manifestaciones
          {manifestations.length > 0 && (
            <span className="ml-1.5 tabular-nums text-ink/70">({manifestations.length})</span>
          )}
          {selectedCount > 0 && (
            <span className="ml-1 tabular-nums text-ink/70">· {selectedCount} para reafirmar</span>
          )}
        </span>
        <ChevronDown
          className={`w-[18px] h-[18px] transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </button>

      {expanded && (
        <div className="mt-1">
          <p className="mb-2 text-meta text-ink/70">
            Selecciona las manifestaciones que quieres reafirmar esta noche
          </p>

          {manifestations.map((m) => (
            <ManifestationCard
              key={m.id}
              manifestation={m}
              isSelected={selectedIds.has(m.id)}
              onToggle={() => toggleManifestation(m.id)}
              onFulfill={() => handleFulfill(m.id)}
              onDelete={() => handleDelete(m.id)}
            />
          ))}

          {manifestations.length === 0 && !showCreateForm && (
            <p className="py-3 text-meta text-ink/70">Aún no tienes manifestaciones activas</p>
          )}

          {showCreateForm ? (
            <div className="pt-2">
              <textarea
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="Escribe lo que quieres manifestar..."
                maxLength={200}
                rows={2}
                className="w-full resize-none border-0 border-b border-ink/10 bg-transparent px-0 py-2 font-reading text-reading text-ink placeholder:text-ink/60 focus:border-ink/30 focus:outline-none"
                autoFocus
              />
              <div className="flex items-center gap-2 mt-2">
                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={!newContent.trim() || creating}
                  className="flex-1 min-h-[44px] rounded-lg bg-ink text-meta font-medium text-canvas transition-opacity active:opacity-60 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {creating ? 'Creando...' : 'Crear manifestación'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateForm(false);
                    setNewContent('');
                  }}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink/70 transition-opacity hover:text-ink active:opacity-60"
                  aria-label="Cancelar"
                >
                  <X className="w-[18px] h-[18px]" strokeWidth={1.5} />
                </button>
              </div>
              <p className="mt-1 text-meta tabular-nums text-ink/70">{newContent.length}/200 caracteres</p>
            </div>
          ) : (
            manifestations.length < 5 && (
              <button
                type="button"
                onClick={() => setShowCreateForm(true)}
                className="flex items-center gap-2 w-full min-h-[44px] text-meta text-ink/70 transition-opacity hover:text-ink active:opacity-60"
              >
                <Plus className="w-[18px] h-[18px]" strokeWidth={1.5} />
                <span>Agregar manifestación</span>
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}
