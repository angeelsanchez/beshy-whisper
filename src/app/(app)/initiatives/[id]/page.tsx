'use client';

import { useParams, useRouter } from 'next/navigation';
import { useState, useCallback } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useInitiativeDetail } from '@/hooks/useInitiativeDetail';
import { useInitiativeCheckin } from '@/hooks/useInitiativeCheckin';
import { useInitiatives } from '@/hooks/useInitiatives';
import type { Initiative, InitiativeProgress, InitiativeParticipant, InitiativeDailyProgress } from '@/types/initiative';
import InitiativeProgressRing from '@/components/InitiativeProgressRing';
import InitiativeCheckinButton from '@/components/InitiativeCheckinButton';
import InitiativeWeeklyGrid from '@/components/InitiativeWeeklyGrid';
import InitiativeCommunityStreak from '@/components/InitiativeCommunityStreak';
import InitiativeParticipantList from '@/components/InitiativeParticipantList';
import InitiativeManageBar from '@/components/InitiativeManageBar';
import InitiativeCreateSheet from '@/components/InitiativeCreateSheet';

const InitiativeChat = dynamic(() => import('@/components/InitiativeChat'), { ssr: false });

type DetailTab = 'details' | 'chat';

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00');
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
}

function getTrackingLabel(type: string, targetValue: number | null, unit: string | null): string {
  if (type === 'binary') return 'Check-in diario';
  if (type === 'timer' && targetValue && unit) return `${targetValue} ${unit}/día (temporizador)`;
  if (type === 'quantity' && targetValue && unit) return `${targetValue} ${unit}/día`;
  return type;
}

const TOAST_DURATION_MS = 3000;

function getTabClass(isActive: boolean): string {
  return isActive ? 'border-ink text-ink' : 'border-transparent text-ink/70';
}

interface InitiativeDetailsProps {
  readonly initiative: Initiative;
  readonly todayProgress: InitiativeDailyProgress | undefined;
  readonly progress: InitiativeProgress | null;
  readonly participants: ReadonlyArray<InitiativeParticipant>;
  readonly isJoined: boolean;
  readonly isExpired: boolean;
  readonly userCheckedInToday: boolean;
  readonly userTodayValue: number | null;
  readonly checking: boolean;
  readonly joiningFromDetail: boolean;
  readonly leaving: boolean;
  readonly dividerColor: string;
  readonly onCheckin: (value?: number) => void;
  readonly onJoin: () => void;
  readonly onLeave: () => void;
}

function InitiativeDetails({
  initiative,
  todayProgress,
  progress,
  participants,
  isJoined,
  isExpired,
  userCheckedInToday,
  userTodayValue,
  checking,
  joiningFromDetail,
  leaving,
  dividerColor,
  onCheckin,
  onJoin,
  onLeave,
}: InitiativeDetailsProps): React.ReactElement {
  return (
    <>
      <div className="flex justify-center">
        <InitiativeProgressRing
          completedCount={todayProgress?.completed_count ?? 0}
          totalParticipants={todayProgress?.total_participants ?? Math.max(initiative.participant_count, 1)}
          size={160}
        />
      </div>

      {isJoined && !isExpired && (
        <InitiativeCheckinButton
          initiativeId={initiative.id}
          trackingType={initiative.tracking_type}
          targetValue={initiative.target_value}
          unit={initiative.unit}
          currentValue={userTodayValue}
          isCheckedIn={userCheckedInToday}
          checking={checking}
          onCheckin={onCheckin}
        />
      )}

      {!isJoined && !isExpired && (
        <button
          onClick={onJoin}
          disabled={joiningFromDetail}
          className={`w-full py-3 rounded-lg font-semibold text-sm bg-ink text-canvas transition-opacity ${
            joiningFromDetail ? 'opacity-50 cursor-not-allowed' : 'active:opacity-60'
          }`}
        >
          {joiningFromDetail ? 'Uniéndose...' : 'Unirse a esta iniciativa'}
        </button>
      )}

      {isExpired && (
        <div className="text-center py-3 text-sm text-ink/70">
          Esta iniciativa ha finalizado
        </div>
      )}

      {progress && progress.weekly.length > 0 && (
        <section>
          <h2 className="text-heading font-semibold mb-2 text-ink">
            Última semana
          </h2>
          <InitiativeWeeklyGrid weekly={progress.weekly} />
        </section>
      )}

      {progress && progress.community_streak > 0 && (
        <InitiativeCommunityStreak streak={progress.community_streak} />
      )}

      {participants.length > 0 && (
        <section>
          <h2 className="text-heading font-semibold mb-2 text-ink">
            Participantes ({participants.length})
          </h2>
          <InitiativeParticipantList
            participants={participants}
          />
        </section>
      )}

      <div className={`border-t pt-4 space-y-2 ${dividerColor}`}>
        <h2 className="text-heading font-semibold text-ink">
          Información
        </h2>
        <p className="text-sm text-ink">{initiative.description}</p>
        <div className="grid grid-cols-2 gap-2 text-meta text-ink/70">
          <div>
            <span className="font-medium">Inicio:</span> {formatDate(initiative.start_date)}
          </div>
          {initiative.end_date && (
            <div>
              <span className="font-medium">Fin:</span> {formatDate(initiative.end_date)}
            </div>
          )}
          <div>
            <span className="font-medium">Tipo:</span> {getTrackingLabel(initiative.tracking_type, initiative.target_value, initiative.unit)}
          </div>
          {initiative.max_participants && (
            <div>
              <span className="font-medium">Máximo:</span> {initiative.max_participants} personas
            </div>
          )}
          {progress && (
            <div>
              <span className="font-medium">Días activos:</span> {progress.days_completed}/{progress.total_days}
            </div>
          )}
        </div>
      </div>

      {isJoined && (
        <button
          onClick={onLeave}
          disabled={leaving}
          className={`w-full py-2.5 rounded-lg text-sm font-medium border border-ink text-ink transition-opacity ${
            leaving ? 'opacity-50 cursor-not-allowed' : 'active:opacity-60'
          }`}
        >
          {leaving ? 'Saliendo...' : 'Salir de esta iniciativa'}
        </button>
      )}
    </>
  );
}

export default function InitiativeDetailPage(): React.ReactElement | null {
  const params = useParams();
  const router = useRouter();
  const { session, isLoading: authLoading } = useAuthSession();

  const initiativeId = typeof params?.id === 'string' ? params.id : null;
  const {
    initiative,
    progress,
    participants,
    isJoined,
    userCheckedInToday,
    userTodayValue,
    loading,
    refetch,
  } = useInitiativeDetail(initiativeId);
  const { checkin, checking } = useInitiativeCheckin();
  const { join, leave } = useInitiatives();

  const [activeTab, setActiveTab] = useState<DetailTab>('details');
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [joiningFromDetail, setJoiningFromDetail] = useState(false);
  const [editing, setEditing] = useState(false);
  const [ending, setEnding] = useState(false);

  const dividerColor = 'border-ink/10';

  const showToastMsg = useCallback((message: string) => {
    setToastMessage(message);
    setShowToast(true);
    setTimeout(() => setShowToast(false), TOAST_DURATION_MS);
  }, []);

  const handleCheckin = useCallback(async (value?: number) => {
    if (!initiativeId) return;
    const result = await checkin(initiativeId, value);
    if (result) {
      if (result.milestone) {
        showToastMsg(result.milestone.message);
      } else if (result.community_progress.is_perfect_day) {
        showToastMsg('¡Día perfecto! Todos completaron hoy');
      }
      refetch();
    }
  }, [initiativeId, checkin, refetch, showToastMsg]);

  const handleLeave = useCallback(async () => {
    if (!initiativeId) return;
    setLeaving(true);
    const success = await leave(initiativeId);
    setLeaving(false);
    if (success) {
      router.push('/habits');
    }
  }, [initiativeId, leave, router]);

  const handleEnd = useCallback(async () => {
    if (!initiativeId) return;
    setEnding(true);
    try {
      const res = await fetch(`/api/initiatives/${initiativeId}`, { method: 'DELETE' });
      if (!res.ok) {
        showToastMsg('No se pudo terminar la iniciativa');
        return;
      }
      window.dispatchEvent(new Event('initiatives-changed'));
      router.push('/habits');
    } catch {
      showToastMsg('Error de conexión');
    } finally {
      setEnding(false);
    }
  }, [initiativeId, router, showToastMsg]);

  const handleSaved = useCallback(() => {
    setEditing(false);
    showToastMsg('Cambios guardados');
    window.dispatchEvent(new Event('initiatives-changed'));
    refetch();
  }, [refetch, showToastMsg]);

  const handleJoinFromDetail = useCallback(async () => {
    if (!initiativeId) return;
    setJoiningFromDetail(true);
    const success = await join(initiativeId);
    setJoiningFromDetail(false);
    if (success) {
      showToastMsg('Te has unido a la iniciativa');
      refetch();
    }
  }, [initiativeId, join, refetch, showToastMsg]);

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <p className="text-sm text-ink/70">Cargando...</p>
      </div>
    );
  }

  if (!session) {
    router.replace('/login');
    return null;
  }

  if (!initiative) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-canvas">
        <p className="text-sm text-ink">Iniciativa no encontrada</p>
        <button
          onClick={() => router.push('/habits')}
          className="text-sm underline text-ink/70"
        >
          Volver
        </button>
      </div>
    );
  }

  const todayProgress = progress?.today;
  const isExpired = initiative.end_date !== null && initiative.end_date < new Date().toISOString().slice(0, 10);
  const isChatActive = activeTab === 'chat' && isJoined;
  const isAdmin = session.user.role === 'admin';
  const canManage = initiative.creator_id === session.user.id || isAdmin;

  return (
    <div className={`bg-canvas text-ink ${
      isChatActive
        ? 'chat-fullscreen flex flex-col overflow-hidden'
        : 'lg:pl-20 min-h-screen pb-24 lg:pb-8'
    }`}>
      <div className={`max-w-lg mx-auto px-4 pt-4 w-full ${
        isChatActive ? 'flex flex-col flex-1 min-h-0 gap-5' : 'space-y-5'
      }`}>
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push('/habits')}
            className="w-8 h-8 flex items-center justify-center text-ink transition-opacity active:opacity-60"
            aria-label="Volver"
          >
            <ArrowLeft className="w-5 h-5" strokeWidth={1.5} />
          </button>
          <h1 className="text-title font-semibold truncate flex-1 min-w-0">
            {initiative.name}
          </h1>
        </div>

        {isJoined && (
          <div className="flex border-b border-ink/10">
            <button
              onClick={() => setActiveTab('details')}
              className={`flex-1 py-2 -mb-px border-b-2 text-sm font-medium transition-colors ${getTabClass(activeTab === 'details')}`}
            >
              Detalles
            </button>
            <button
              onClick={() => setActiveTab('chat')}
              className={`flex-1 py-2 -mb-px border-b-2 text-sm font-medium transition-colors ${getTabClass(activeTab === 'chat')}`}
            >
              Chat
            </button>
          </div>
        )}

        {activeTab === 'details' && (
          <InitiativeDetails
            initiative={initiative}
            todayProgress={todayProgress}
            progress={progress}
            participants={participants}
            isJoined={isJoined}
            isExpired={isExpired}
            userCheckedInToday={userCheckedInToday}
            userTodayValue={userTodayValue}
            checking={checking}
            joiningFromDetail={joiningFromDetail}
            leaving={leaving}
            dividerColor={dividerColor}
            onCheckin={handleCheckin}
            onJoin={handleJoinFromDetail}
            onLeave={handleLeave}
          />
        )}

        {activeTab === 'details' && canManage && (
          <InitiativeManageBar ending={ending} onEdit={() => setEditing(true)} onEnd={handleEnd} />
        )}

        {activeTab === 'chat' && isJoined && initiativeId && (
          <InitiativeChat
            initiativeId={initiativeId}
            userId={session.user.id}
            userName={session.user.name ?? null}
            userAlias={session.user.alias ?? null}
            userPhotoUrl={session.user.profile_photo_url ?? null}
            participants={participants}
          />
        )}
      </div>

      {editing && (
        <InitiativeCreateSheet
          isAdmin={isAdmin}
          initiative={initiative}
          onClose={() => setEditing(false)}
          onSaved={handleSaved}
        />
      )}

      {showToast && (
        <div
          role="status"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}
          className="fixed left-1/2 -translate-x-1/2 flex items-center gap-2 bg-ink text-canvas px-4 py-3 rounded-lg text-sm z-[70]"
        >
          <Check className="w-[18px] h-[18px] shrink-0" strokeWidth={1.5} />
          {toastMessage}
        </div>
      )}
    </div>
  );
}
