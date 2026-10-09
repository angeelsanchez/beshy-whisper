'use client';

import { useState } from 'react';
import { useOnThisDay, type MemoryGroup } from '@/hooks/useOnThisDay';
import { isMood, getMoodLabel } from '@/types/mood';
import { ChevronDown } from 'lucide-react';

interface OnThisDaySectionProps {
  readonly userId: string | null | undefined;
}

function formatMemoryDate(fecha: string): string {
  const date = new Date(fecha);
  return date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatMemoryMeta(memory: MemoryGroup['memories'][number]): string {
  const parts = [formatMemoryDate(memory.fecha), memory.franja === 'DIA' ? 'Día' : 'Noche'];
  if (memory.mood && isMood(memory.mood)) parts.push(getMoodLabel(memory.mood));
  return parts.join(' · ');
}

function MemoryGroupCard({
  group,
  expanded,
  onToggle,
}: {
  readonly group: MemoryGroup;
  readonly expanded: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <div className="border-b border-ink/10">
      <button
        type="button"
        onClick={onToggle}
        className="flex min-h-11 w-full items-center justify-between py-3 text-left transition-opacity duration-150 active:opacity-60"
        aria-expanded={expanded}
      >
        <span className="text-sm font-medium">{group.label}</span>
        <ChevronDown
          size={18}
          strokeWidth={1.5}
          aria-hidden="true"
          className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
        />
      </button>

      {expanded && (
        <div className="space-y-5 pb-5">
          {group.memories.map((memory) => (
            <blockquote key={memory.id}>
              <p className="max-w-[65ch] whitespace-pre-wrap break-words font-reading text-reading">
                {memory.mensaje}
              </p>
              <footer className="mt-1 text-meta text-ink/60">{formatMemoryMeta(memory)}</footer>
            </blockquote>
          ))}
        </div>
      )}
    </div>
  );
}

export default function OnThisDaySection({ userId }: OnThisDaySectionProps) {
  const { groups, loading } = useOnThisDay(userId);
  const [expandedGroups, setExpandedGroups] = useState<Set<number>>(new Set());

  if (loading || groups.length === 0) return null;

  const toggleGroup = (monthsAgo: number): void => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(monthsAgo)) {
        next.delete(monthsAgo);
      } else {
        next.add(monthsAgo);
      }
      return next;
    });
  };

  return (
    <div className="mb-6">
      <h3 className="mb-1 text-heading font-semibold text-ink">En este día</h3>
      <div className="border-t border-ink/10">
        {groups.map((group) => (
          <MemoryGroupCard
            key={group.monthsAgo}
            group={group}
            expanded={expandedGroups.has(group.monthsAgo)}
            onToggle={() => toggleGroup(group.monthsAgo)}
          />
        ))}
      </div>
    </div>
  );
}
