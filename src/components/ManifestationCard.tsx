'use client';

import { Check, MoreVertical, Trash2 } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import type { Manifestation } from '@/hooks/useManifestations';

interface ManifestationCardProps {
  readonly manifestation: Manifestation;
  readonly isSelected: boolean;
  readonly onToggle: () => void;
  readonly onFulfill: () => void;
  readonly onDelete: () => void;
}

export default function ManifestationCard({
  manifestation,
  isSelected,
  onToggle,
  onFulfill,
  onDelete,
}: ManifestationCardProps): React.ReactElement {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }

    if (menuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  return (
    <div
      className={`flex items-center gap-3 w-full py-2 border-b border-ink/10 text-meta transition-colors ${
        isSelected ? 'text-ink' : 'text-ink/70'
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        className={`w-5 h-5 rounded border flex items-center justify-center flex-shrink-0 transition-colors active:opacity-60 ${
          isSelected ? 'border-ink bg-ink text-canvas' : 'border-ink/60'
        }`}
        aria-label={isSelected ? 'Deseleccionar manifestación' : 'Seleccionar manifestación'}
      >
        {isSelected && <Check className="w-3.5 h-3.5" strokeWidth={2} />}
      </button>

      <span className="flex-1 min-w-0 line-clamp-2 text-left">{manifestation.content}</span>

      <span className="flex-shrink-0 tabular-nums text-ink/60">{manifestation.daysManifesting} días</span>

      {manifestation.reaffirmedToday && (
        <span className="flex flex-shrink-0 items-center gap-1 font-medium text-ink">
          <Check className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
          Hoy
        </span>
      )}

      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((prev) => !prev);
          }}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded transition-opacity text-ink/70 hover:text-ink active:opacity-60"
          aria-label="Más opciones"
        >
          <MoreVertical className="w-[18px] h-[18px]" strokeWidth={1.5} />
        </button>

        {menuOpen && (
          <div className="absolute right-0 top-full z-50 mt-1 min-w-[140px] rounded-lg border border-ink/10 bg-field py-1">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onFulfill();
              }}
              className="flex items-center gap-2 w-full px-3 py-3 text-meta text-ink hover:bg-ink/5 active:opacity-60"
            >
              <Check className="w-[18px] h-[18px]" strokeWidth={1.5} />
              <span>Se cumplió</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onDelete();
              }}
              className="flex items-center gap-2 w-full px-3 py-3 text-meta text-ink hover:bg-ink/5 active:opacity-60"
            >
              <Trash2 className="w-[18px] h-[18px]" strokeWidth={1.5} />
              <span>Eliminar</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
