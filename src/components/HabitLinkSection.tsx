'use client';

import { useState, useEffect, useCallback } from 'react';
import { X, Check, UserPlus, Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import type { Habit } from '@/hooks/useHabits';
import type { HabitLink } from '@/hooks/useHabitLinks';
import Avatar from '@/components/Avatar';
import HabitLinkRequestModal from '@/components/HabitLinkRequestModal';

interface HabitLinkSectionProps {
  readonly habitId: string;
  readonly habits: Habit[];
  readonly currentUserId: string;
}

export default function HabitLinkSection({
  habitId,
  habits,
  currentUserId,
}: HabitLinkSectionProps): React.ReactElement {
  const [links, setLinks] = useState<HabitLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const fetchLinks = useCallback(async () => {
    try {
      const res = await fetch('/api/habits/links');
      if (!res.ok) {
        setLoading(false);
        return;
      }
      const data = await res.json();
      setLinks(data.links ?? []);
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLinks();
  }, [fetchLinks]);

  const linksForThisHabit = links.filter(
    link =>
      link.status === 'accepted' &&
      (link.requester_habit_id === habitId || link.responder_habit_id === habitId)
  );

  const pendingForThisHabit = links.filter(
    link =>
      link.status === 'pending' &&
      link.requester_habit_id === habitId &&
      link.requester_id === currentUserId
  );

  const hasActiveLinks = linksForThisHabit.length > 0;
  const hasPending = pendingForThisHabit.length > 0;

  const handleRequestLink = async (
    responderId: string,
    requesterHabitId: string,
    message?: string
  ): Promise<boolean> => {
    try {
      const res = await fetch('/api/habits/links/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ responderId, requesterHabitId, message }),
      });
      if (!res.ok) return false;
      await fetchLinks();
      return true;
    } catch {
      return false;
    }
  };

  const handleDeleteLink = async (linkId: string): Promise<void> => {
    setDeleting(linkId);
    try {
      const res = await fetch(`/api/habits/links/${linkId}`, { method: 'DELETE' });
      if (res.ok) {
        setLinks(prev => prev.filter(l => l.id !== linkId));
      }
    } catch {
      // silently fail
    } finally {
      setDeleting(null);
    }
  };

  const text = 'text-ink';
  const muted = 'text-ink/60';

  if (loading) {
    return (
      <div className={`border-t border-ink/10 pt-4 ${text}`}>
        <div className={`flex items-center gap-2 text-meta ${muted}`}>
          <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
          Cargando...
        </div>
      </div>
    );
  }

  const partnerNames = linksForThisHabit
    .map(l => {
      const partner = l.requester_id === currentUserId ? l.responder : l.requester;
      return partner.name || partner.alias;
    })
    .join(', ');

  return (
    <div className={`border-t border-ink/10 pt-2 ${text}`}>
      <button
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        className="w-full flex items-center justify-between py-2 transition-opacity active:opacity-60"
      >
        <div className="text-left">
          <h3 className="text-sm font-semibold">
            Compañero de hábito
            {hasActiveLinks && (
              <span className={`ml-2 text-meta font-normal ${muted}`}>
                {linksForThisHabit.length} {linksForThisHabit.length === 1 ? 'activo' : 'activos'}
              </span>
            )}
            {!hasActiveLinks && hasPending && (
              <span className={`ml-2 text-meta font-normal ${muted}`}>Pendiente</span>
            )}
          </h3>
          {!expanded && (
            <p className={`text-meta ${muted}`}>
              {hasActiveLinks ? partnerNames : 'Es más difícil abandonar si alguien cuenta contigo'}
            </p>
          )}
        </div>
        {expanded
          ? <ChevronUp className="w-[18px] h-[18px]" strokeWidth={1.5} />
          : <ChevronDown className="w-[18px] h-[18px]" strokeWidth={1.5} />
        }
      </button>

      {expanded && (
        <div className="pt-2 pb-2 space-y-4">
          <p className={`text-meta leading-relaxed ${muted}`}>
            Cuando alguien cuenta contigo, es más difícil abandonar. Invita a alguien y comprometeos con el mismo objetivo.
          </p>

          {linksForThisHabit.length > 0 && (
            <div className="space-y-2">
              <p className={`text-meta font-medium ${muted}`}>Haciendo este hábito contigo</p>
              {linksForThisHabit.map(link => {
                const isRequester = link.requester_id === currentUserId;
                const partner = isRequester ? link.responder : link.requester;
                const partnerCompleted = link.partner_completed_today;

                return (
                  <div
                    key={link.id}
                    className="flex items-center gap-3 py-3 border-b border-ink/10"
                  >
                    <Avatar
                      src={partner.profile_photo_url}
                      name={partner.name || partner.alias}
                      size="sm"
                    />
                    <div className="flex-1 min-w-0">
                      <span className="text-xs font-medium block truncate">
                        {partner.name || partner.alias}
                      </span>
                      <span className={`text-meta flex items-center gap-1 ${partnerCompleted ? 'text-ink' : muted}`}>
                        {partnerCompleted ? (
                          <>
                            <Check className="w-3.5 h-3.5" strokeWidth={1.5} />
                            Ha completado hoy
                          </>
                        ) : (
                          'Pendiente hoy'
                        )}
                      </span>
                    </div>
                    <button
                      onClick={() => handleDeleteLink(link.id)}
                      disabled={deleting === link.id}
                      className="p-2 rounded-lg transition-opacity text-ink/60 active:opacity-60 disabled:opacity-40"
                      title="Desvincular"
                      aria-label="Desvincular"
                    >
                      {deleting === link.id ? (
                        <Loader2 className="w-[18px] h-[18px] animate-spin" strokeWidth={1.5} />
                      ) : (
                        <X className="w-[18px] h-[18px]" strokeWidth={1.5} />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {pendingForThisHabit.length > 0 && (
            <div className="space-y-2">
              <p className={`text-meta font-medium ${muted}`}>Esperando respuesta</p>
              {pendingForThisHabit.map(link => (
                <div
                  key={link.id}
                  className="flex items-center gap-3 py-3 border-b border-ink/10 opacity-70"
                >
                  <Avatar
                    src={link.responder.profile_photo_url}
                    name={link.responder.name || link.responder.alias}
                    size="sm"
                  />
                  <div className="flex-1 min-w-0">
                    <span className="text-xs font-medium block truncate">
                      {link.responder.name || link.responder.alias}
                    </span>
                    <span className={`text-meta ${muted}`}>Solicitud enviada</span>
                  </div>
                  <button
                    onClick={() => handleDeleteLink(link.id)}
                    disabled={deleting === link.id}
                    className="text-meta px-2 py-1 rounded-lg transition-opacity text-ink/70 active:opacity-60"
                  >
                    {deleting === link.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
                    ) : (
                      'Cancelar'
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}

          <button
            onClick={() => setShowModal(true)}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-semibold transition-opacity active:opacity-60 bg-ink text-canvas hover:bg-ink-hover"
          >
            <UserPlus className="w-[18px] h-[18px]" strokeWidth={1.5} />
            Invitar a alguien
          </button>
        </div>
      )}

      <HabitLinkRequestModal
        isOpen={showModal}
        myHabits={habits}
        preSelectedHabitId={habitId}
        onClose={() => setShowModal(false)}
        onSubmit={handleRequestLink}
      />
    </div>
  );
}
