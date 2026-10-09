'use client';

import { useState } from 'react';
import { Check, X, Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import type { HabitLink } from '@/hooks/useHabitLinks';
import Avatar from '@/components/Avatar';
import AppIcon from '@/components/AppIcon';

interface HabitLinkPendingListProps {
  readonly pendingReceived: HabitLink[];
  readonly pendingSent: HabitLink[];
  readonly onRespond: (linkId: string, action: 'accept' | 'decline') => Promise<boolean>;
  readonly onCancel: (linkId: string) => Promise<boolean>;
}

export default function HabitLinkPendingList({
  pendingReceived,
  pendingSent,
  onRespond,
  onCancel,
}: HabitLinkPendingListProps): React.ReactElement | null {
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(true);

  if (pendingReceived.length === 0 && pendingSent.length === 0) return null;

  const text = 'text-ink';
  const muted = 'text-ink/60';

  const handleAccept = async (linkId: string): Promise<void> => {
    setProcessingId(linkId);
    await onRespond(linkId, 'accept');
    setProcessingId(null);
  };

  const handleDecline = async (linkId: string): Promise<void> => {
    setProcessingId(linkId);
    await onRespond(linkId, 'decline');
    setProcessingId(null);
  };

  const handleCancel = async (linkId: string): Promise<void> => {
    setProcessingId(linkId);
    await onCancel(linkId);
    setProcessingId(null);
  };

  return (
    <div className={`border-t border-ink/10 pt-2 ${text}`}>
      <button
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        className="w-full flex items-center justify-between py-2 transition-opacity active:opacity-60"
      >
        <div className="text-left">
          <h3 className="text-sm font-semibold">
            Invitaciones a hábitos
            {pendingReceived.length > 0 && (
              <span className={`ml-2 text-meta font-normal tabular-nums ${muted}`}>
                {pendingReceived.length}
              </span>
            )}
          </h3>
          {!expanded && (
            <p className={`text-meta ${muted}`}>
              {pendingReceived.length > 0
                ? `${pendingReceived.length} invitación${pendingReceived.length > 1 ? 'es' : ''} pendiente${pendingReceived.length > 1 ? 's' : ''}`
                : `${pendingSent.length} enviada${pendingSent.length > 1 ? 's' : ''}`
              }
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
          {pendingReceived.length > 0 && (
            <div className="space-y-3">
              <p className={`text-meta font-medium ${muted}`}>Te invitan a unirte</p>
              {pendingReceived.map(link => {
                const requesterName = link.requester.name || link.requester.alias;
                const isProcessing = processingId === link.id;
                const habit = link.requester_habit;

                return (
                  <div
                    key={link.id}
                    className="py-3 border-b border-ink/10"
                  >
                    <div className="flex items-start gap-3 mb-3">
                      <Avatar
                        src={link.requester.profile_photo_url}
                        name={requesterName}
                        size="sm"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm">
                          <span className="font-medium">{requesterName}</span>
                          <span className={muted}> te invita a hacer juntos:</span>
                        </p>
                        {link.message && (
                          <p className={`text-meta mt-1 italic ${muted}`}>
                            &ldquo;{link.message}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 p-3 mb-3 rounded-lg border border-ink/10">
                      {habit.icon && (
                        <AppIcon identifier={habit.icon} className="w-5 h-5 flex-shrink-0 text-ink" />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate">{habit.name}</p>
                        <p className={`text-meta ${muted}`}>
                          Se añadirá a tus hábitos si aceptas
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={() => handleAccept(link.id)}
                        disabled={isProcessing}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-opacity bg-ink text-canvas active:opacity-60 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {isProcessing ? (
                          <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                        ) : (
                          <Check className="w-4 h-4" strokeWidth={1.5} />
                        )}
                        Unirme
                      </button>
                      <button
                        onClick={() => handleDecline(link.id)}
                        disabled={isProcessing}
                        aria-label="Rechazar invitación"
                        className="px-4 py-2.5 rounded-lg border border-ink/20 text-ink transition-opacity active:opacity-60 disabled:opacity-40"
                      >
                        <X className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {pendingSent.length > 0 && (
            <div className="space-y-2">
              <p className={`text-meta font-medium ${muted}`}>Enviadas por ti</p>
              {pendingSent.map(link => {
                const responderName = link.responder.name || link.responder.alias;
                const isProcessing = processingId === link.id;
                return (
                  <div
                    key={link.id}
                    className="flex items-center gap-3 py-3 border-b border-ink/10 opacity-70"
                  >
                    <Avatar
                      src={link.responder.profile_photo_url}
                      name={responderName}
                      size="sm"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm">
                        <span className="font-medium">{link.requester_habit.name}</span>
                        <span className={muted}> → </span>
                        <span className="font-medium">{responderName}</span>
                      </p>
                      <span className={`text-meta ${muted}`}>Esperando respuesta...</span>
                    </div>
                    <button
                      onClick={() => handleCancel(link.id)}
                      disabled={isProcessing}
                      className="text-meta px-2 py-1.5 rounded-lg font-medium transition-opacity text-ink/70 active:opacity-60"
                    >
                      {isProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} /> : 'Cancelar'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
