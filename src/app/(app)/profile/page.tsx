'use client';

import { useState, useEffect, Suspense } from 'react';
import { clearWhisperDrafts } from '@/lib/whisper-draft';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { logger } from '@/lib/logger';

import { SearchParamsWrapper } from '@/components/SearchParamsWrapper';
import { supabase } from '@/lib/supabase';
import dynamic from 'next/dynamic';
import LikeButton from '@/components/LikeButton';
import RepostButton from '@/components/RepostButton';
import ObjectivesList from '@/components/ObjectivesList';

import OnThisDaySection from '@/components/OnThisDaySection';
import PullToRefresh from '@/components/PullToRefresh';
import FollowButton from '@/components/FollowButton';
import FollowCounts from '@/components/FollowCounts';
import StartDmButton from '@/components/StartDmButton';
import FollowListModal from '@/components/FollowListModal';
import Avatar from '@/components/Avatar';
import { isMood, getMoodLabel } from '@/types/mood';
import { Check, CircleAlert, Ellipsis } from 'lucide-react';
import { SHOW_PUBLIC_COUNTS } from '@/lib/constants';
import { useActivityData } from '@/hooks/useActivityData';
import { fetchOwnEntries } from '@/lib/own-entries-client';
import Link from 'next/link';
import StatsSection from '@/components/StatsSection';
import PlanStatusCard from '@/components/PlanStatusCard';
import UserSafetyActions from '@/components/UserSafetyActions';
import { useBlockedUsers } from '@/hooks/useBlockedUsers';
import { useFollowRelation } from '@/hooks/useFollowRelation';
import { MUTUAL_FOLLOW_REQUIRED_MESSAGE } from '@/lib/follow-relation';
import { useTheme } from '@/context/ThemeContext';

const ProfileEditForm = dynamic(() => import('@/components/ProfileEditForm'), {
  ssr: false,
});

const NotificationPreferencesPanel = dynamic(() => import('@/components/NotificationPreferencesPanel'), {
  ssr: false,
});

const PrivacyPreferencesPanel = dynamic(() => import('@/components/PrivacyPreferencesPanel'), {
  ssr: false,
});

const NameUpdateForm = dynamic(() => import('@/components/NameUpdateForm'), {
  ssr: false,
});

const DownloadPDFModal = dynamic(() => import('@/components/DownloadPDFModal'), {
  ssr: false,
});


type ProfileTab = 'whispers' | 'reposts';

interface UserEntry {
  id: string;
  mensaje: string;
  fecha: string;
  franja: 'DIA' | 'NOCHE';
  likes_count: number;
  objectives?: Array<{
    id: string;
    text: string;
    done: boolean;
  }>;
  is_private: boolean;
  mood?: string | null;
}

interface RepostedEntry extends UserEntry {
  user_id: string | null;
  nombre: string;
  guest: boolean;
  edited?: boolean;
  display_id: string;
  display_name: string;
  has_objectives: boolean;
  profile_photo_url: string | null;
  reposted_at: string;
}

interface UserProfile {
  id: string;
  alias: string;
  bsy_id: string;
  name: string;
  total_likes: number;
  completed_objectives: number;
  profile_photo_url?: string | null;
  bio?: string | null;
}

type ProfileEntry = Omit<UserEntry, 'likes_count'>;

interface ProfileEntriesResult {
  readonly entries: ProfileEntry[];
  readonly completedObjectives: number;
}

/**
 * Perfil propio: por API, privados incluidos (la anon key solo ve los
 * públicos y los objetivos de entries públicos).
 */
async function loadOwnProfileEntries(): Promise<ProfileEntriesResult> {
  const { entries } = await fetchOwnEntries({ fields: 'list' });
  const completedObjectives = entries.reduce(
    (total, entry) => total + entry.objectives.filter(objective => objective.done).length,
    0,
  );
  return {
    completedObjectives,
    entries: entries.map(entry => ({
      id: entry.id,
      mensaje: entry.mensaje,
      fecha: entry.fecha,
      // SEMANA se pinta como hasta ahora (la lectura anon tampoco lo tipaba).
      franja: entry.franja as UserEntry['franja'],
      is_private: entry.is_private === true,
      mood: entry.mood,
      objectives: entry.franja === 'DIA' && entry.objectives.length > 0
        ? entry.objectives.map(({ id, text, done }) => ({ id, text, done }))
        : undefined,
    })),
  };
}

/** Perfil ajeno: solo lo público, con la anon key (RLS). */
async function loadPublicProfileEntries(userId: string): Promise<ProfileEntriesResult> {
  const { data: entriesData, error: entriesError } = await supabase
    .from('entries')
    .select('id, mensaje, fecha, franja, is_private, mood')
    .eq('user_id', userId)
    .eq('guest', false)
    .eq('is_private', false)
    .order('fecha', { ascending: false });

  if (entriesError) throw new Error(entriesError.message);

  const { data: completedObjectives, error: completedError } = await supabase
    .from('objectives')
    .select('id')
    .eq('user_id', userId)
    .eq('done', true);
  if (completedError) {
    logger.error('Error fetching completed objectives', { error: String(completedError) });
  }

  const entries: ProfileEntry[] = (entriesData ?? []).map(entry => ({ ...entry }));
  const dayEntryIds = entries.filter(entry => entry.franja === 'DIA').map(entry => entry.id);
  if (dayEntryIds.length === 0) {
    return { entries, completedObjectives: completedObjectives?.length || 0 };
  }

  const { data: objectivesData, error: objectivesError } = await supabase
    .from('objectives')
    .select('id, entry_id, text, done')
    .in('entry_id', dayEntryIds);
  if (objectivesError) {
    logger.error('Error al cargar objetivos', { error: String(objectivesError) });
  }

  const objectivesByEntry = new Map<string, Array<{ id: string; text: string; done: boolean }>>();
  for (const objective of objectivesData ?? []) {
    const list = objectivesByEntry.get(objective.entry_id) ?? [];
    list.push({ id: objective.id, text: objective.text, done: objective.done });
    objectivesByEntry.set(objective.entry_id, list);
  }

  return {
    completedObjectives: completedObjectives?.length || 0,
    entries: entries.map(entry => (
      entry.franja === 'DIA' && objectivesByEntry.has(entry.id)
        ? { ...entry, objectives: objectivesByEntry.get(entry.id) }
        : entry
    )),
  };
}

export default function Profile() {
  const { session, status, isAuthenticated } = useAuthSession();
  const [entries, setEntries] = useState<UserEntry[]>([]);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isEditFormExpanded, setIsEditFormExpanded] = useState(false);
  const [isNotificationsExpanded, setIsNotificationsExpanded] = useState(false);
  const [isPrivacyExpanded, setIsPrivacyExpanded] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null);
  // Añadir estado para el modal de descarga de PDF
  const [isPDFModalOpen, setIsPDFModalOpen] = useState(false);
  // Estado para la confirmación de logout
  const [showLogoutConfirmation, setShowLogoutConfirmation] = useState(false);
  // Estado para la edición de posts
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingMessage, setEditingMessage] = useState('');
  const [showOptionsMenu, setShowOptionsMenu] = useState<string | null>(null);
  const [privacyLoading, setPrivacyLoading] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [followListModal, setFollowListModal] = useState<{ isOpen: boolean; type: 'followers' | 'following' }>({
    isOpen: false, type: 'followers',
  });
  const [activeProfileTab, setActiveProfileTab] = useState<ProfileTab>('whispers');
  const [repostedEntries, setRepostedEntries] = useState<RepostedEntry[]>([]);
  const [repostsLoading, setRepostsLoading] = useState(false);
  const { blocked, blockedBy, markUnblocked } = useBlockedUsers(isAuthenticated);
  const [unblocking, setUnblocking] = useState(false);
  const [unblockError, setUnblockError] = useState('');

  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(session?.user?.id || null);
  
  useEffect(() => {
    if (session?.user?.id && !userId) {
      setUserId(session.user.id);
    }
  }, [session?.user?.id, userId]);
  
  // Use custom hook for time of day
  const { isDay } = useTheme();
  const { streak } = useActivityData(session?.user?.id === userId ? userId : null);

  useEffect(() => {
    if (activeProfileTab !== 'reposts' || !userId) return;

    const controller = new AbortController();
    setRepostsLoading(true);

    const fetchReposts = async () => {
      try {
        const res = await fetch(`/api/reposts/user?userId=${userId}&limit=50`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          setRepostsLoading(false);
          return;
        }
        const data = await res.json();
        setRepostedEntries(data.entries || []);
      } catch (err) {
        if (err instanceof Error && err.name !== 'AbortError') {
          setRepostedEntries([]);
        }
      } finally {
        setRepostsLoading(false);
      }
    };

    fetchReposts();
    return () => controller.abort();
  }, [activeProfileTab, userId]);

  // Handle pull-to-refresh
  const handleRefresh = async () => {
    // Force a re-render by updating the refresh key
    setRefreshKey(prev => prev + 1);
    
    // Reset error state
    setError('');
    
    // Add a small delay for better UX
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Clear any caches if needed
    if ('caches' in window) {
      try {
        const cacheNames = await caches.keys();
        await Promise.all(
          cacheNames.map(cacheName => caches.delete(cacheName))
        );
      } catch {
        // Cache clearing is best-effort
      }
    }
  };

  const handleUnblock = async (targetUserId: string): Promise<void> => {
    if (unblocking) return;
    setUnblocking(true);
    setUnblockError('');
    try {
      const res = await fetch(`/api/blocks/${encodeURIComponent(targetUserId)}`, { method: 'DELETE' });
      if (!res.ok) {
        setUnblockError('No se pudo desbloquear. Inténtalo de nuevo.');
        return;
      }
      markUnblocked(targetUserId);
      setRefreshKey(prev => prev + 1);
    } catch (err) {
      logger.warn('Error unblocking user from profile', { detail: err instanceof Error ? err.message : String(err) });
      setUnblockError('Error de conexión. Inténtalo de nuevo.');
    } finally {
      setUnblocking(false);
    }
  };

  // Handle name updates
  const handleNameUpdated = (newName: string) => {
    if (userProfile) {
      setUserProfile({
        ...userProfile,
        name: newName
      });
    }
  };

  // Toggle edit form visibility
  const toggleEditForm = () => {
    setIsEditFormExpanded(!isEditFormExpanded);
  };

  // Delete post
  const handleDeletePost = async (entryId: string) => {
    if (deleteLoading) return;
    
    setDeleteLoading(true);
    setError('');
    setDeleteSuccess(null);
    
    try {
      const response = await fetch(`/api/posts/delete?entryId=${entryId}`, {
        method: 'DELETE',
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Error al eliminar el post');
      }
      
      // Clear confirmation state
      setDeleteConfirmation(null);
      
      // Show success message
      setDeleteSuccess('Tu post ha sido eliminado.');
      
      // Get the deleted entry's likes count before removing it from state
      const deletedEntryLikes = entries.find(entry => entry.id === entryId)?.likes_count || 0;
      
      // Update local state to remove the deleted entry using functional update
      setEntries(prevEntries => prevEntries.filter(entry => entry.id !== entryId));
      
      // Update total likes count
      if (userProfile) {
        setUserProfile(prevProfile => {
          if (!prevProfile) return prevProfile;
          return {
            ...prevProfile,
            total_likes: Math.max(0, prevProfile.total_likes - deletedEntryLikes)
          };
        });
      }
      
      // Hide success message after 3 seconds
      setTimeout(() => {
        setDeleteSuccess(null);
      }, 3000);
    } catch (err) {
      logger.error('Error deleting post', { error: String(err) });
      setError(err instanceof Error ? err.message : 'Error al eliminar el post');
    } finally {
      setDeleteLoading(false);
    }
  };

  // Iniciar edición de un post
  const startEditingPost = (entry: UserEntry) => {
    setEditingPostId(entry.id);
    setEditingMessage(entry.mensaje);
    setShowOptionsMenu(null); // Cerrar el menú de opciones
  };
  
  // Cancelar la edición de un post
  const cancelEditingPost = () => {
    setEditingPostId(null);
    setEditingMessage('');
  };
  
  // Guardar los cambios de un post editado
  const saveEditedPost = async (entryId: string) => {
    try {
      // Validar que el mensaje no esté vacío
      if (!editingMessage.trim()) {
        setError('El mensaje no puede estar vacío');
        return;
      }
      
      // Validar longitud máxima
      if (editingMessage.length > 300) {
        setError('El mensaje no puede exceder los 300 caracteres');
        return;
      }
      
      // Enviar la petición para actualizar el post
      const response = await fetch(`/api/posts/update`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          entryId,
          mensaje: editingMessage,
        }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Error al actualizar el post');
      }
      
      // Mostrar mensaje de éxito
      setDeleteSuccess('Post actualizado correctamente');
      
      // Limpiar estado de edición
      setEditingPostId(null);
      setEditingMessage('');
      
      // Actualizar la entrada en el estado local usando functional update
      setEntries(prevEntries => prevEntries.map(entry => 
        entry.id === entryId 
          ? { ...entry, mensaje: editingMessage }
          : entry
      ));
      
      // Ocultar mensaje de éxito después de 3 segundos
      setTimeout(() => {
        setDeleteSuccess(null);
      }, 3000);
    } catch (err) {
      logger.error('Error updating post', { error: String(err) });
      setError(err instanceof Error ? err.message : 'Error al actualizar el post');
    }
  };

  // Toggle post privacy
  const togglePostPrivacy = async (entry: UserEntry) => {
    if (privacyLoading === entry.id) return;
    
    setPrivacyLoading(entry.id);
    setError('');
    
    try {
      const newPrivacyState = !entry.is_private;
      
      const response = await fetch(`/api/posts/update`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          entryId: entry.id,
          is_private: newPrivacyState,
        }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Error al cambiar la privacidad del post');
      }
      
      // Show success message
      setDeleteSuccess(`Post marcado como ${newPrivacyState ? 'privado' : 'público'}`);
      
      // Close options menu
      setShowOptionsMenu(null);
      
      // Update the entry in local state using functional update
      setEntries(prevEntries => prevEntries.map(e => 
        e.id === entry.id 
          ? { ...e, is_private: newPrivacyState }
          : e
      ));
      
      // Hide success message after 3 seconds
      setTimeout(() => {
        setDeleteSuccess(null);
      }, 3000);
    } catch (err) {
      logger.error('Error toggling post privacy', { error: String(err) });
      setError(err instanceof Error ? err.message : 'Error al cambiar la privacidad del post');
    } finally {
      setPrivacyLoading(null);
    }
  };

  useEffect(() => {
    // Redirect if not authenticated or still loading
    if (status === 'loading') return;
    
    // Redirect to home page if user is not authenticated and there's no user param
    if (!isAuthenticated && !userId) {
      router.push('/');
      return;
    }
    
    // Main function to load all user data
    const loadUserData = async () => {
      if (!userId) return;
      
      try {
        setLoading(true);
        
        // Get user profile
        const { data: userData, error: userError } = await supabase
          .from('users')
          .select('id, alias, bsy_id, name, profile_photo_url, bio')
          .eq('id', userId)
          .single();
        
        if (userError) {
          logger.error('Error fetching user profile', { error: String(userError) });
          setError('Error al cargar el perfil del usuario.');
          setLoading(false);
          return;
        }
        
        if (!userData) {
          logger.error('No user data found', { userId: userId ?? 'null' });
          setError('Usuario no encontrado.');
          setLoading(false);
          return;
        }
        
        const isOwn = session?.user?.id === userId;
        let loaded: ProfileEntriesResult;
        try {
          loaded = isOwn ? await loadOwnProfileEntries() : await loadPublicProfileEntries(userId);
        } catch (entriesError) {
          logger.error('Error fetching user entries', { error: String(entriesError), own: isOwn });
          setError('Error al cargar los whispers. Por favor, intenta de nuevo más tarde.');
          setLoading(false);
          return;
        }
        const completedObjectivesCount = loaded.completedObjectives;

        const entryIds = loaded.entries.map(entry => entry.id);

        let totalLikes = 0;
        const likesCountMap = new Map<string, number>();

        if (entryIds.length > 0) {
          const { data: likesData, error: likesError } = await supabase
            .from('likes')
            .select('id, entry_id')
            .in('entry_id', entryIds);

          if (likesError) {
            logger.error('Error fetching likes data', { error: String(likesError) });
          } else if (likesData && likesData.length > 0) {
            totalLikes = likesData.length;

            likesData.forEach(like => {
              if (like && like.entry_id) {
                const entryId = like.entry_id;
                const currentCount = likesCountMap.get(entryId) || 0;
                likesCountMap.set(entryId, currentCount + 1);
              }
            });
          }
        }

        const entriesWithObjectives: UserEntry[] = loaded.entries.map(entry => ({
          ...entry,
          likes_count: likesCountMap.get(entry.id) || 0
        }));

        // Set user profile with total likes
        setUserProfile({
          ...userData,
          total_likes: totalLikes,
          completed_objectives: completedObjectivesCount
        });
        
        // Set entries with likes count
        setEntries(entriesWithObjectives);
      } catch (err) {
        logger.error('Unexpected error loading user data', { error: String(err) });
        setError('Error inesperado. Por favor, intenta de nuevo más tarde.');
      } finally {
        setLoading(false);
      }
    };
    
    loadUserData();
  }, [session, status, isAuthenticated, router, userId, refreshKey]);

  // Format date as dd/mm/yy
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = String(date.getFullYear()).slice(-2);
    
    return `${day}/${month}/${year}`;
  };

  // Format time as hh:mm
  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  };

  const isOwnProfile = session?.user?.id === userId;
  const { relation, loading: relationLoading } = useFollowRelation(userId, Boolean(session?.user?.id) && !isOwnProfile);
  // A failed check (null) keeps the DM button: /api/messages/start decides and the button explains a refusal.
  const showDmButton = !relationLoading && relation?.canMessage !== false;
  const showMutualHint = !relationLoading && relation?.mutual === false;
  const showTownLink = !relationLoading && relation?.canVisitTown === true;
  const showCounts = isOwnProfile || SHOW_PUBLIC_COUNTS;
  const displayName = userProfile?.name || (isOwnProfile ? session?.user?.name : 'Usuario');
  const profileStats = [
    `${entries.length} ${entries.length === 1 ? 'whisper' : 'whispers'}`,
    ...(isOwnProfile ? [`Racha: ${streak} ${streak === 1 ? 'día' : 'días'}`] : []),
  ].join(' · ');

  const viewerBlockedProfile = !isOwnProfile && !!userId && blocked.has(userId);
  const profileBlocked = !isOwnProfile && !!userId && (viewerBlockedProfile || blockedBy.has(userId));

  if (profileBlocked && userId) {
    return (
      <div className="w-full min-h-screen bg-canvas">
        <Suspense fallback={null}>
          <SearchParamsWrapper onUserIdChange={setUserId} defaultUserId={session?.user?.id} />
        </Suspense>
        <section className="w-full max-w-[600px] mx-auto px-4 py-16 text-center text-ink">
          <p className="text-base font-medium">No puedes ver este perfil.</p>
          {viewerBlockedProfile && (
            <>
              <p className="mt-2 text-meta text-ink/70">
                Has bloqueado a esta persona. Puedes desbloquearla cuando quieras.
              </p>
              <button
                type="button"
                onClick={() => handleUnblock(userId)}
                disabled={unblocking}
                className="mt-4 text-sm font-medium text-ink underline underline-offset-4 transition-opacity active:opacity-60 disabled:opacity-60"
              >
                {unblocking ? 'Desbloqueando…' : 'Desbloquear'}
              </button>
              {unblockError && (
                <p role="alert" className="mt-3 text-sm text-ink">{unblockError}</p>
              )}
            </>
          )}
        </section>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="w-full max-w-[600px] mx-auto px-4 py-8 text-center text-ink bg-canvas">
        <p className="text-meta text-ink/70">Cargando whispers…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full max-w-[600px] mx-auto px-4 py-8 text-ink bg-canvas">
        <p role="alert" className="flex items-center gap-2 font-medium">
          <CircleAlert className="w-5 h-5 shrink-0" strokeWidth={1.5} />
          {error}
        </p>
      </div>
    );
  }

  const textAction = 'text-sm font-medium text-ink underline-offset-4 transition-opacity active:opacity-60';

  return (
    <div className="w-full min-h-screen overflow-x-hidden bg-canvas">
      <Suspense fallback={null}>
        <SearchParamsWrapper onUserIdChange={setUserId} defaultUserId={session?.user?.id} />
      </Suspense>
      <PullToRefresh onRefresh={handleRefresh}>
        <div className="w-full max-w-[600px] mx-auto px-4 py-8 text-ink">
      <header className="flex flex-col items-center text-center mb-6">
        <Avatar
          src={userProfile?.profile_photo_url}
          name={displayName}
          size="lg"
        />
        {userProfile && (
          <>
            <h1 className="text-title font-semibold mt-3">{displayName}</h1>
            <p className="text-meta text-ink/70">
              {userProfile.bsy_id || userProfile.alias}
              {!isOwnProfile && ' · Visitando'}
            </p>
            {userProfile.bio && (
              <p className="text-sm text-ink/70 max-w-xs mt-2">{userProfile.bio}</p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-x-2 mt-2 text-meta text-ink/70 tabular-nums">
              <span>{profileStats}</span>
              {userId && (
                <>
                  <span aria-hidden="true">·</span>
                  <FollowCounts
                    userId={userId}
                    onFollowersClick={() => setFollowListModal({ isOpen: true, type: 'followers' })}
                    onFollowingClick={() => setFollowListModal({ isOpen: true, type: 'following' })}
                  />
                </>
              )}
            </div>
          </>
        )}

        {userProfile && userId && !isOwnProfile && (
          <>
            <div className="flex items-center gap-2 mt-4">
              <FollowButton targetUserId={userId} />
              {showDmButton && <StartDmButton targetUserId={userId} />}
              {showTownLink && (
                <Link
                  href={`/pueblo?visitar=${userId}`}
                  className="rounded-full border border-ink/20 px-3 py-1.5 text-meta transition-opacity active:opacity-60"
                >
                  Su pueblo
                </Link>
              )}
              <UserSafetyActions targetUserId={userId} targetName={displayName || 'Usuario'} />
            </div>
            {showMutualHint && (
              <p className="mt-2 max-w-xs text-meta text-ink/70">{MUTUAL_FOLLOW_REQUIRED_MESSAGE}</p>
            )}
          </>
        )}

        {isOwnProfile && userProfile && (
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 mt-4">
            <button
              onClick={toggleEditForm}
              className={`${textAction} ${isEditFormExpanded ? 'underline' : ''}`}
              aria-label="Editar perfil"
            >
              {isEditFormExpanded ? 'Cerrar editor' : 'Editar perfil'}
            </button>
            <Link href="/invitar" className={textAction}>
              Invitar amigos
            </Link>
            <Link href="/ayuda" className={textAction}>
              Ayuda
            </Link>
            <button
              onClick={() => setIsNotificationsExpanded(prev => !prev)}
              className={`${textAction} ${isNotificationsExpanded ? 'underline' : ''}`}
              aria-label="Configurar notificaciones"
            >
              {isNotificationsExpanded ? 'Cerrar notificaciones' : 'Notificaciones'}
            </button>
            <button
              onClick={() => setIsPrivacyExpanded(prev => !prev)}
              className={`${textAction} ${isPrivacyExpanded ? 'underline' : ''}`}
              aria-label="Configurar privacidad"
            >
              {isPrivacyExpanded ? 'Cerrar privacidad' : 'Privacidad'}
            </button>
            {entries.length > 0 && (
              <button
                onClick={() => setIsPDFModalOpen(true)}
                className={textAction}
                aria-label="Descargar mis pensamientos en PDF"
              >
                Descargar PDF
              </button>
            )}
            <button
              onClick={() => setShowLogoutConfirmation(true)}
              className={`${textAction} text-ink/70`}
              aria-label="Cerrar sesión"
            >
              Cerrar sesión
            </button>
          </div>
        )}
      </header>

      {showLogoutConfirmation && (
        <>
          <button type="button" aria-label="Cerrar" className="fixed inset-0 bg-ink/40 z-40 cursor-default" onClick={() => setShowLogoutConfirmation(false)} />
          <div role="dialog" aria-modal="true" className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 p-5 rounded-xl shadow-sheet z-50 w-[85vw] max-w-sm bg-field">
            <p className="text-sm text-ink mb-4 font-medium">
              ¿Estás seguro de que quieres cerrar sesión?
            </p>
            <div className="flex justify-end items-center gap-4">
              <button
                onClick={() => setShowLogoutConfirmation(false)}
                className="py-2 text-sm font-medium text-ink underline underline-offset-4 active:opacity-60"
              >
                Cancelar
              </button>
              <button
                onClick={() => { clearWhisperDrafts(); void signOut({ callbackUrl: '/login' }); }}
                className="px-4 py-2 bg-ink text-canvas text-sm font-medium rounded-lg hover:bg-ink-hover transition-colors active:opacity-60"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        </>
      )}

      {deleteSuccess && (
        <p role="status" className="flex items-center gap-2 mb-4 text-sm">
          <Check className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          {deleteSuccess}
        </p>
      )}

      {isOwnProfile && (
        <DownloadPDFModal
          isOpen={isPDFModalOpen}
          onClose={() => setIsPDFModalOpen(false)}
          entries={entries}
          userName={userProfile?.name || (session?.user?.name as string) || 'Usuario'}
          userId={userProfile?.bsy_id || userProfile?.alias || ''}
          bsyId={userProfile?.bsy_id || userProfile?.alias || ''}
          profilePhotoUrl={userProfile?.profile_photo_url}
          isDay={isDay}
        />
      )}

      {isOwnProfile && isEditFormExpanded && (
        <div className="mb-6 pb-6 border-b border-ink/10">
          <ProfileEditForm
            currentPhotoUrl={userProfile?.profile_photo_url}
            currentBio={userProfile?.bio}
            userName={userProfile?.name || session?.user?.name}
            onUpdate={(fields) => {
              setUserProfile(prev => prev ? { ...prev, ...fields } : prev);
            }}
          />
          <div className="mt-4 pt-4 border-t border-ink/10">
            <NameUpdateForm
              onNameUpdated={handleNameUpdated}
              className="text-ink"
              isExpanded={true}
              onToggleExpand={toggleEditForm}
            />
          </div>
        </div>
      )}

      {isOwnProfile && isNotificationsExpanded && (
        <div className="mb-6 pb-6 border-b border-ink/10">
          <NotificationPreferencesPanel />
        </div>
      )}

      {isOwnProfile && isPrivacyExpanded && (
        <div className="mb-6 pb-6 border-b border-ink/10">
          <PrivacyPreferencesPanel />
        </div>
      )}

      {isOwnProfile && userProfile && <PlanStatusCard />}

      {isOwnProfile && userProfile && (
        <StatsSection userId={userId} isDay={isDay} isOwnProfile={isOwnProfile} />
      )}

      {isOwnProfile && userProfile && (
        <OnThisDaySection userId={userId} />
      )}

      <div className="flex gap-6 mb-2 border-b border-ink/10" role="tablist" aria-label="Secciones del perfil">
        {(['whispers', 'reposts'] as const).map(tab => (
          <button
            key={tab}
            role="tab"
            aria-selected={activeProfileTab === tab}
            onClick={() => setActiveProfileTab(tab)}
            className={`py-2.5 text-base border-b-2 -mb-px transition-colors ${
              activeProfileTab === tab
                ? 'border-ink text-ink font-medium'
                : 'border-transparent text-ink/70'
            }`}
          >
            {tab === 'whispers' ? 'Whispers' : 'Reposts'}
          </button>
        ))}
      </div>

      {activeProfileTab === 'whispers' && (
      <>
      {entries.length === 0 ? (
        <div className="py-10 text-center">
          <p>
            {isOwnProfile ? 'Aún no has publicado whispers.' : 'Esta persona aún no ha publicado whispers.'}
          </p>
          <p className="text-meta text-ink/70 mt-2">
            {isOwnProfile ? 'Tus whispers aparecerán aquí cuando los publiques.' : 'Los whispers aparecerán aquí cuando se publiquen.'}
          </p>
        </div>
      ) : (
        <div>
          {entries.map((entry) => (
            <article
              key={entry.id}
              className="mb-3 rounded-xl bg-field px-4 py-5"
            >
              <p className="text-meta text-ink/70 mb-2 tabular-nums">
                {[
                  formatDate(entry.fecha),
                  formatTime(entry.fecha),
                  entry.franja === 'DIA' ? 'Día' : 'Noche',
                  entry.mood && isMood(entry.mood) ? getMoodLabel(entry.mood) : null,
                  entry.is_private ? 'Privado' : null,
                ].filter(Boolean).join(' · ')}
              </p>

              {editingPostId === entry.id ? (
                <div className="mb-4">
                  <textarea
                    value={editingMessage}
                    onChange={(e) => setEditingMessage(e.target.value)}
                    className="w-full p-3 rounded-lg border border-ink/30 focus:outline-none focus:border-ink resize-none transition-colors bg-field font-reading text-reading"
                    rows={3}
                    maxLength={300}
                  />
                  <div className="flex justify-between items-center mt-2">
                    <div className="text-meta text-ink/70 tabular-nums">
                      {editingMessage.length}/300
                    </div>
                    <div className="flex items-center gap-4">
                      <button
                        onClick={cancelEditingPost}
                        className="py-1 text-sm font-medium text-ink underline underline-offset-4 active:opacity-60"
                      >
                        Cancelar
                      </button>
                      <button
                        onClick={() => saveEditedPost(entry.id)}
                        className="px-3 py-1 rounded-lg text-sm bg-ink text-canvas hover:bg-ink-hover transition-colors active:opacity-60"
                      >
                        Guardar
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mb-3 text-reading font-reading max-w-[65ch] break-words whitespace-pre-wrap overflow-hidden">{entry.mensaje}</p>
              )}

              {entry.franja === 'DIA' && (
                <ObjectivesList
                  entryId={entry.id}
                  authorId={userId || null}
                  isPrivate={entry.is_private}
                />
              )}

              <div className="flex items-center gap-2">
                <LikeButton
                  entryId={entry.id}
                  initialLikeCount={entry.likes_count}
                  isDay={isDay}
                  showCount={showCounts}
                />
                <RepostButton
                  entryId={entry.id}
                  isDay={isDay}
                  showCount={showCounts}
                />

                {isOwnProfile && (
                  <div className="relative">
                    <button
                      onClick={() => setShowOptionsMenu(showOptionsMenu === entry.id ? null : entry.id)}
                      className="p-2 rounded-full transition-opacity active:opacity-60"
                      aria-label="Opciones"
                      title="Opciones"
                    >
                      <Ellipsis className="w-5 h-5" strokeWidth={1.5} />
                    </button>

                    {showOptionsMenu === entry.id && (
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 rounded-xl shadow-sheet z-10 w-48 overflow-hidden bg-field border border-ink/10">
                        <button
                          onClick={() => startEditingPost(entry)}
                          className="w-full px-4 py-3 text-left text-sm text-ink border-b border-ink/10 active:opacity-60 transition-opacity"
                        >
                          Editar
                        </button>
                        <button
                          onClick={() => togglePostPrivacy(entry)}
                          disabled={privacyLoading === entry.id}
                          className={`w-full px-4 py-3 text-left text-sm text-ink border-b border-ink/10 transition-opacity ${
                            privacyLoading === entry.id ? 'opacity-60 cursor-not-allowed' : 'active:opacity-60'
                          }`}
                        >
                          {privacyLoading === entry.id
                            ? 'Cambiando...'
                            : entry.is_private
                              ? 'Hacer público'
                              : 'Hacer privado'
                          }
                        </button>
                        <button
                          onClick={() => setDeleteConfirmation(entry.id)}
                          className="w-full px-4 py-3 text-left text-sm font-medium text-ink active:opacity-60 transition-opacity"
                        >
                          Eliminar
                        </button>
                      </div>
                    )}

                    {deleteConfirmation === entry.id && (
                      <>
                        <button type="button" aria-label="Cerrar" className="modal-overlay cursor-default" onClick={() => setDeleteConfirmation(null)} />
                        <div className="fixed sm:absolute bottom-auto sm:bottom-full left-1/2 sm:left-0 -translate-x-1/2 sm:translate-x-0 top-1/2 sm:top-auto -translate-y-1/2 sm:translate-y-0 sm:mb-2 p-4 rounded-xl shadow-sheet z-50 w-[90vw] max-w-xs sm:w-64 bg-field">
                          <p className="text-meta text-ink mb-3">
                            ¿Estás seguro de que quieres eliminar este post? Esta acción no se puede deshacer.
                          </p>
                          <div className="flex justify-between items-center gap-2">
                            <button
                              onClick={() => handleDeletePost(entry.id)}
                              disabled={deleteLoading}
                              className={`px-3 py-1 border border-ink text-ink text-meta font-medium rounded-lg ${deleteLoading ? 'opacity-60 cursor-not-allowed' : 'active:opacity-60'}`}
                            >
                              {deleteLoading ? 'Eliminando...' : 'Eliminar'}
                            </button>
                            <button
                              onClick={() => setDeleteConfirmation(null)}
                              className="py-1 text-meta font-medium text-ink underline underline-offset-4 active:opacity-60"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      </>
      )}

      {activeProfileTab === 'reposts' && (
        <>
          {repostsLoading ? (
            <div className="w-full text-center py-8 text-ink">
              <p className="text-meta text-ink/70">Cargando reposts...</p>
            </div>
          ) : repostedEntries.length === 0 ? (
            <div className="py-10 text-center">
              <p>
                {isOwnProfile ? 'No has reposteado nada aún.' : 'Este usuario no ha reposteado nada aún.'}
              </p>
              <p className="text-meta text-ink/70 mt-2">
                {isOwnProfile ? 'Los whispers que repostees aparecerán aquí.' : 'Los reposts aparecerán aquí.'}
              </p>
            </div>
          ) : (
            <div>
              {repostedEntries.map((entry) => (
                <article
                  key={`repost-${entry.id}`}
                  className="mb-3 rounded-xl bg-field px-4 py-5"
                >
                  <p className="text-meta text-ink/70 mb-1">
                    {isOwnProfile ? 'Reposteaste' : `${userProfile?.name || 'Usuario'} reposteó`}
                    {' · '}
                    {new Date(entry.reposted_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}
                  </p>
                  <p className="text-meta text-ink/70 mb-2 tabular-nums">
                    {[
                      `${entry.display_name} ${entry.display_id}`.trim(),
                      new Date(entry.fecha).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit' }),
                      new Date(entry.fecha).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
                      entry.franja === 'DIA' ? 'Día' : 'Noche',
                      entry.mood && isMood(entry.mood) ? getMoodLabel(entry.mood) : null,
                    ].filter(Boolean).join(' · ')}
                  </p>
                  <p className="mb-3 text-reading font-reading max-w-[65ch] break-words whitespace-pre-wrap overflow-hidden">{entry.mensaje}</p>
                  <div className="flex items-center gap-2">
                    <LikeButton
                      entryId={entry.id}
                      initialLikeCount={entry.likes_count}
                      isDay={isDay}
                      showCount={SHOW_PUBLIC_COUNTS}
                    />
                    <RepostButton
                      entryId={entry.id}
                      isDay={isDay}
                      showCount={SHOW_PUBLIC_COUNTS}
                    />
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
        </div>
      </PullToRefresh>

      {userId && (
        <FollowListModal
          isOpen={followListModal.isOpen}
          onClose={() => setFollowListModal(prev => ({ ...prev, isOpen: false }))}
          userId={userId}
          type={followListModal.type}
        />
      )}
    </div>
  );
}
