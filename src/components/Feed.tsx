'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Check, CircleAlert, Ellipsis, Globe, Lock, Pencil, Share, Trash2 } from 'lucide-react';
import { useAuthSession } from '@/hooks/useAuthSession';
import { getCurrentUserId } from '@/utils/user-helpers';
import { formatRelativeTime } from '@/utils/relative-time';
import { usePostContext, EntryWithUser } from '@/context/PostContext';
import { supabase } from '@/lib/supabase';
import { SHOW_PUBLIC_COUNTS } from '@/lib/constants';
import LikeButton from './LikeButton';
import RepostButton from './RepostButton';
import ObjectivesList from './ObjectivesList';
import EntryHabitsDisplay from './EntryHabitsDisplay';
import FeedFilter from './FeedFilter';
import NightReflectionCard from '@/components/NightReflectionCard';
import { isMood, getMoodLabel } from '@/types/mood';
import { useActiveChallenge } from '@/hooks/useActiveChallenge';
import { logger } from '@/lib/logger';
import UserSafetyActions from '@/components/UserSafetyActions';
import { useBlockedUsers } from '@/hooks/useBlockedUsers';
import { isTemporaryEntryId } from '@/utils/entry-ids';
import { isNetworkFailure } from '@/lib/connectivity';

const SocialShareModal = dynamic(() => import('./SocialShareModal'), {
  ssr: false,
});

const ACTION_ICON_SIZE = 18;
const ICON_STROKE_WIDTH = 1.5;
const PAGE_SIZE = 10;
const MAX_MESSAGE_LENGTH = 300;
const FRANJA_LABELS: Readonly<Record<EntryWithUser['franja'], string>> = {
  DIA: 'Día',
  NOCHE: 'Noche',
  SEMANA: 'Semana',
};

const ICON_BUTTON_CLASS =
  'inline-flex h-11 w-11 items-center justify-center rounded-full text-ink/70 transition-colors duration-150 hover:text-ink active:opacity-60';
const MENU_ITEM_CLASS =
  'flex w-full items-center gap-2 px-4 py-3 text-left text-sm text-ink transition-colors duration-150 hover:bg-ink/5';

function isModerationHidden(entry: EntryWithUser): boolean {
  const { hidden_at: hiddenAt } = entry as EntryWithUser & { readonly hidden_at?: string | null };
  return Boolean(hiddenAt);
}

function formatFullDate(dateString: string): string {
  return new Date(dateString).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' });
}

function EntryMeta({ entry, isChallenge, isOwn }: {
  readonly entry: EntryWithUser;
  readonly isChallenge: boolean;
  readonly isOwn: boolean;
}): React.ReactElement {
  const parts: string[] = [FRANJA_LABELS[entry.franja]];
  if (entry.mood && isMood(entry.mood)) parts.push(getMoodLabel(entry.mood));
  if (isOwn && entry.is_private) parts.push('Privado');
  if (entry.edited) parts.push('Editado');
  if (isChallenge) parts.push('Reto');

  return (
    <p className="mb-2 truncate text-meta text-ink/70">
      {entry.guest ? (
        <span>{entry.display_id}</span>
      ) : (
        <Link href={`/profile?user=${entry.user_id}`} className="hover:underline">
          {entry.display_id}
        </Link>
      )}
      {' · '}
      <time dateTime={entry.fecha} title={formatFullDate(entry.fecha)}>
        {formatRelativeTime(entry.fecha)}
      </time>
      {' · '}
      {parts.join(' · ')}
    </p>
  );
}

interface EntryMenuProps {
  readonly entry: EntryWithUser;
  readonly isOpen: boolean;
  readonly isDeleteOpen: boolean;
  readonly privacyLoading: boolean;
  readonly deleteLoading: boolean;
  readonly onToggle: () => void;
  readonly onEdit: () => void;
  readonly onTogglePrivacy: () => void;
  readonly onAskDelete: () => void;
  readonly onCancelDelete: () => void;
  readonly onConfirmDelete: () => void;
}

function privacyLabel(entry: EntryWithUser, loading: boolean): string {
  if (loading) return 'Cambiando…';
  return entry.is_private ? 'Hacer público' : 'Hacer privado';
}

function EntryMenu(props: EntryMenuProps): React.ReactElement {
  const { entry, isOpen, isDeleteOpen, privacyLoading, deleteLoading } = props;
  const PrivacyIcon = entry.is_private ? Globe : Lock;

  return (
    <div className="relative">
      <button
        onClick={props.onToggle}
        className={ICON_BUTTON_CLASS}
        aria-label="Opciones"
        aria-expanded={isOpen}
        title="Opciones"
      >
        <Ellipsis size={ACTION_ICON_SIZE} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="Opciones del whisper"
          className="absolute bottom-full left-1/2 z-10 mb-2 w-48 -translate-x-1/2 overflow-hidden rounded-lg border border-ink/10 bg-canvas"
        >
          <button role="menuitem" onClick={props.onEdit} className={MENU_ITEM_CLASS}>
            <Pencil size={16} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" /> Editar
          </button>
          <button
            role="menuitem"
            onClick={props.onTogglePrivacy}
            disabled={privacyLoading}
            className={`${MENU_ITEM_CLASS} disabled:cursor-not-allowed disabled:opacity-60`}
          >
            <PrivacyIcon size={16} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />
            {privacyLabel(entry, privacyLoading)}
          </button>
          <button role="menuitem" onClick={props.onAskDelete} className={MENU_ITEM_CLASS}>
            <Trash2 size={16} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" /> Eliminar
          </button>
        </div>
      )}

      {isDeleteOpen && (
        <>
          <div className="modal-overlay" aria-hidden="true" onClick={props.onCancelDelete} />
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Confirmar eliminación"
            className="fixed left-1/2 top-1/2 z-50 w-[90vw] max-w-xs -translate-x-1/2 -translate-y-1/2 rounded-xl bg-field p-4 shadow-sheet sm:w-64"
          >
            <p className="mb-4 text-sm text-ink">
              ¿Seguro que quieres eliminar este whisper? Esta acción no se puede deshacer.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={props.onCancelDelete}
                className="rounded-lg px-3 py-2 text-sm text-ink/70 transition-opacity duration-150 active:opacity-60"
              >
                Cancelar
              </button>
              <button
                onClick={props.onConfirmDelete}
                disabled={deleteLoading}
                className="rounded-lg border border-ink px-3 py-2 text-sm font-medium text-ink transition-opacity duration-150 active:opacity-60 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deleteLoading ? 'Eliminando…' : 'Eliminar'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function FeedSkeleton(): React.ReactElement {
  return (
    <div role="status" aria-label="Cargando whispers" className="space-y-6 py-6">
      {[0, 1, 2].map((key) => (
        <div key={key} className="space-y-2">
          <div className="h-3 w-40 animate-pulse rounded bg-ink/5" />
          <div className="h-4 w-full animate-pulse rounded bg-ink/5" />
          <div className="h-4 w-4/5 animate-pulse rounded bg-ink/5" />
        </div>
      ))}
    </div>
  );
}

function FeedEmptyState({ isFollowing }: { readonly isFollowing: boolean }): React.ReactElement {
  return (
    <div className="py-12 text-center">
      <p className="mb-2 text-ink/70">
        {isFollowing ? 'Todavía no hay whispers de quienes sigues.' : 'Aún no hay whispers.'}
      </p>
      <Link
        href={isFollowing ? '/search' : '/create'}
        className="text-meta font-medium underline underline-offset-2"
      >
        {isFollowing ? 'Buscar personas a las que seguir' : 'Sé el primero en escribir'}
      </Link>
    </div>
  );
}

export default function Feed() {
  const { entries: allEntries, loading } = usePostContext();
  const [visibleEntries, setVisibleEntries] = useState<EntryWithUser[]>([]);
  const [error, setError] = useState('');
  const [dbStatus, setDbStatus] = useState<'connecting' | 'connected' | 'error'>('connecting');
  const [showLoadingError, setShowLoadingError] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const { session, isAuthenticated } = useAuthSession();
  const currentUserId = getCurrentUserId(session);
  const [deleteConfirmation, setDeleteConfirmation] = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null);
  // Estado para la edición de posts
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingMessage, setEditingMessage] = useState('');
  const [showOptionsMenu, setShowOptionsMenu] = useState<string | null>(null);
  const [socialShareModal, setSocialShareModal] = useState<{ isOpen: boolean; entry: EntryWithUser | null }>({
    isOpen: false,
    entry: null
  });
  const [privacyLoading, setPrivacyLoading] = useState<string | null>(null);
  const { challenge: activeChallenge } = useActiveChallenge();
  const [challengeEntryIds, setChallengeEntryIds] = useState<Set<string>>(new Set());
  const [feedFilter, setFeedFilter] = useState<'all' | 'following'>('all');
  const [followingEntries, setFollowingEntries] = useState<EntryWithUser[]>([]);
  const [followingLoading, setFollowingLoading] = useState(false);
  const { isHidden } = useBlockedUsers(isAuthenticated);

  const safeEntries = useMemo(() => {
    const source = feedFilter === 'all' ? allEntries : followingEntries;
    return source.filter(
      (entry) => !isModerationHidden(entry) && !isHidden(entry.user_id) && !isHidden(entry.reposted_by?.user_id),
    );
  }, [feedFilter, allEntries, followingEntries, isHidden]);

  // Check database connection with AbortController
  useEffect(() => {
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => {
      setShowLoadingError(true);
    }, 3000); // Reduced timeout from 5 to 3 seconds

    const checkDbConnection = async () => {
      try {
        // `id` is a column anon can read; the old `select('count')` was refused by RLS (42501) on every visit.
        const { error } = await supabase
          .from('entries')
          .select('id', { count: 'exact', head: true })
          .abortSignal(abortController.signal);

        if (abortController.signal.aborted) return;

        // Only an unreachable network is worth a Sentry event: a refused query still means the backend answered.
        if (error && isNetworkFailure(error)) {
          logger.error('Feed connectivity check failed', { detail: error.message });
          setDbStatus('error');
          return;
        }

        setDbStatus('connected');
        clearTimeout(timeoutId);
      } catch (err) {
        if (abortController.signal.aborted) return;
        if (isNetworkFailure(err)) {
          logger.error('Feed connectivity check failed', { detail: err instanceof Error ? err.message : String(err) });
          setDbStatus('error');
          return;
        }
        setDbStatus('connected');
      }
    };
    
    checkDbConnection();

    return () => {
      abortController.abort();
      clearTimeout(timeoutId);
    };
  }, []);

  // Fetch following feed when filter changes
  useEffect(() => {
    if (feedFilter !== 'following' || !isAuthenticated) return;

    const controller = new AbortController();
    setFollowingLoading(true);

    const fetchFollowing = async () => {
      try {
        const res = await fetch('/api/feed?filter=following&limit=50', {
          signal: controller.signal,
        });
        if (!res.ok) {
          setFollowingLoading(false);
          return;
        }
        const data = await res.json();
        const mapped: EntryWithUser[] = (data.entries || []).map((e: Record<string, unknown>) => ({
          ...e,
          user_has_liked: false,
        }));
        setFollowingEntries(mapped);
      } catch (err) {
        if (err instanceof Error && err.name !== 'AbortError') {
          setFollowingEntries([]);
        }
      } finally {
        setFollowingLoading(false);
      }
    };

    fetchFollowing();
    return () => controller.abort();
  }, [feedFilter, isAuthenticated]);

  useEffect(() => {
    if (!activeChallenge) return;
    const fetchChallengeEntries = async () => {
      const { data, error } = await supabase
        .from('challenge_entries')
        .select('entry_id')
        .eq('challenge_id', activeChallenge.id);
      if (!error && data) {
        setChallengeEntryIds(new Set(data.map(d => d.entry_id)));
      }
    };
    fetchChallengeEntries();
  }, [activeChallenge, allEntries]);

  useEffect(() => {
    setVisibleEntries(safeEntries.slice(0, visibleCount));
  }, [safeEntries, visibleCount]);

  // Load more entries
  const loadMore = () => {
    setVisibleCount(prevCount => prevCount + PAGE_SIZE);
  };

  // Delete post with AbortController
  const handleDeletePost = async (entryId: string) => {
    if (deleteLoading) return;
    
    setDeleteLoading(true);
    setError('');
    setDeleteSuccess(null);
    
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), 10000); // 10 second timeout
    
    try {
      const response = await fetch(`/api/posts/delete?entryId=${entryId}`, {
        method: 'DELETE',
        signal: abortController.signal,
      });
      
      clearTimeout(timeoutId);
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Error al eliminar el post');
      }
      
      // Clear confirmation state
      setDeleteConfirmation(null);
      setShowOptionsMenu(null);
      
      // Show success message
      setDeleteSuccess('Tu post ha sido eliminado.');
      
      // Note: The PostContext real-time subscription will automatically handle removing the deleted post
      
      // Hide success message after 3 seconds
      setTimeout(() => {
        setDeleteSuccess(null);
      }, 3000);
    } catch (err) {
      clearTimeout(timeoutId);
      if (err instanceof Error && err.name === 'AbortError') {
        setError('La operación tardó demasiado tiempo');
      } else {
        logger.error('Error deleting post', { error: String(err) });
        setError(err instanceof Error ? err.message : 'Error al eliminar el post');
      }
    } finally {
      setDeleteLoading(false);
    }
  };
  
  // Iniciar edición de un post
  const startEditingPost = (entry: EntryWithUser) => {
    setEditingPostId(entry.id);
    setEditingMessage(entry.mensaje);
    setShowOptionsMenu(null); // Cerrar el menú de opciones
  };
  
  // Cancelar la edición de un post
  const cancelEditingPost = () => {
    setEditingPostId(null);
    setEditingMessage('');
  };
  
  // Guardar los cambios de un post editado con AbortController
  const saveEditedPost = async (entryId: string) => {
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), 10000); // 10 second timeout
    
    try {
      // Validar que el mensaje no esté vacío
      if (!editingMessage.trim()) {
        setError('El mensaje no puede estar vacío');
        return;
      }
      
      // Validar longitud máxima
      if (editingMessage.length > MAX_MESSAGE_LENGTH) {
        setError(`El mensaje no puede exceder los ${MAX_MESSAGE_LENGTH} caracteres`);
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
        signal: abortController.signal,
      });
      
      clearTimeout(timeoutId);
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Error al actualizar el post');
      }
      
      // Mostrar mensaje de éxito
      setDeleteSuccess('Post actualizado correctamente');
      
      // Limpiar estado de edición
      setEditingPostId(null);
      setEditingMessage('');
      
      // Note: The PostContext real-time subscription will automatically handle post updates
      
      // Ocultar mensaje de éxito después de 3 segundos
      setTimeout(() => {
        setDeleteSuccess(null);
      }, 3000);
    } catch (err) {
      clearTimeout(timeoutId);
      if (err instanceof Error && err.name === 'AbortError') {
        setError('La operación tardó demasiado tiempo');
      } else {
        logger.error('Error updating post', { error: String(err) });
        setError(err instanceof Error ? err.message : 'Error al actualizar el post');
      }
    }
  };

  // Open social share modal
  const openSocialShare = (entry: EntryWithUser) => {
    setSocialShareModal({ isOpen: true, entry });
  };

  // Toggle post privacy
  const togglePostPrivacy = async (entry: EntryWithUser) => {
    if (privacyLoading === entry.id) return;
    
    setPrivacyLoading(entry.id);
    setError('');
    
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), 10000);
    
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
        signal: abortController.signal,
      });
      
      clearTimeout(timeoutId);
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Error al cambiar la privacidad del post');
      }
      
      // Show success message
      setDeleteSuccess(`Post marcado como ${newPrivacyState ? 'privado' : 'público'}`);
      
      // Close options menu
      setShowOptionsMenu(null);
      
      // Note: Privacy changes will be reflected through PostContext real-time subscription
      
      // Hide success message after 3 seconds
      setTimeout(() => {
        setDeleteSuccess(null);
      }, 3000);
    } catch (err) {
      clearTimeout(timeoutId);
      if (err instanceof Error && err.name === 'AbortError') {
        setError('La operación tardó demasiado tiempo');
      } else {
        logger.error('Error toggling post privacy', { error: String(err) });
        setError(err instanceof Error ? err.message : 'Error al cambiar la privacidad del post');
      }
    } finally {
      setPrivacyLoading(null);
    }
  };



  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[600px] px-4 text-ink">
        <FeedSkeleton />
        {showLoadingError && (
          <p role="alert" className="flex items-center gap-2 text-meta font-medium text-ink">
            <CircleAlert size={16} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />
            Error al cargar los whispers. Inténtalo de nuevo.
          </p>
        )}
      </div>
    );
  }

  const totalEntries = safeEntries.length;

  return (
    <div className="mx-auto w-full max-w-[600px] px-4 text-ink">
      <NightReflectionCard />

      <FeedFilter
        filter={feedFilter}
        onFilterChange={(f) => { setFeedFilter(f); setVisibleCount(PAGE_SIZE); }}
        isAuthenticated={isAuthenticated}
      />

      {error && (
        <p role="alert" className="mt-4 flex items-center gap-2 text-meta font-medium text-ink">
          <CircleAlert size={16} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />
          {error}
        </p>
      )}

      {deleteSuccess && (
        <p role="status" className="mt-4 flex items-center gap-2 text-meta font-medium text-ink">
          <Check size={16} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />
          {deleteSuccess}
        </p>
      )}

      {followingLoading && feedFilter === 'following' ? (
        <p className="py-8 text-center text-ink/70">Cargando whispers de quienes sigues…</p>
      ) : totalEntries === 0 ? (
        <FeedEmptyState isFollowing={feedFilter === 'following'} />
      ) : (
        <div className={`transition-opacity duration-200 ${dbStatus === 'connecting' ? 'opacity-60' : 'opacity-100'}`}>
          {visibleEntries
            .filter(entry => !isTemporaryEntryId(entry.id))
            .map((entry) => {
              const isOwn = isAuthenticated && !entry.guest && currentUserId === entry.user_id;
              const showCount = isOwn || SHOW_PUBLIC_COUNTS;

              return (
                <article
                  key={entry.id}
                  aria-label={`Whisper de ${entry.display_name}`}
                  className="mb-3 rounded-xl bg-field px-4 py-5"
                >
                  {entry.is_repost && entry.reposted_by && (
                    <p className="mb-1 text-meta text-ink/70">
                      <Link
                        href={`/profile?user=${entry.reposted_by.user_id}`}
                        className="hover:underline"
                      >
                        {entry.reposted_by.display_name}
                      </Link>
                      {' reposteó'}
                    </p>
                  )}

                  <EntryMeta entry={entry} isChallenge={challengeEntryIds.has(entry.id)} isOwn={isOwn} />

                  {editingPostId === entry.id ? (
                    <div className="mb-3">
                      <textarea
                        value={editingMessage}
                        onChange={(e) => setEditingMessage(e.target.value)}
                        className="w-full max-w-[65ch] resize-none rounded-lg border border-ink/20 bg-field p-3 font-reading text-reading focus:border-ink focus:outline-none"
                        rows={3}
                        maxLength={MAX_MESSAGE_LENGTH}
                        aria-label="Editar whisper"
                      />
                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-meta tabular-nums text-ink/70">
                          {editingMessage.length}/{MAX_MESSAGE_LENGTH}
                        </span>
                        <div className="flex gap-3">
                          <button
                            onClick={cancelEditingPost}
                            className="rounded-lg px-3 py-2 text-sm text-ink/70 transition-opacity duration-150 active:opacity-60"
                          >
                            Cancelar
                          </button>
                          <button
                            onClick={() => saveEditedPost(entry.id)}
                            className="rounded-lg bg-ink px-3 py-2 text-sm font-medium text-canvas transition-opacity duration-150 active:opacity-60"
                          >
                            Guardar
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="max-w-[65ch] whitespace-pre-wrap break-words font-reading text-reading">
                      {entry.mensaje}
                    </p>
                  )}

                  {entry.franja === 'DIA' && (
                    <ObjectivesList
                      entryId={entry.id}
                      authorId={entry.user_id}
                      isEditing={editingPostId === entry.id}
                    />
                  )}

                  {entry.franja === 'NOCHE' && <EntryHabitsDisplay entryId={entry.id} />}

                  <div className="-ml-2 mt-2 flex items-center gap-1">
                    <LikeButton
                      className="px-2"
                      entryId={entry.id}
                      initialLikeCount={entry.likes_count}
                      initialLiked={entry.user_has_liked}
                      showCount={showCount}
                    />
                    <RepostButton
                      className="px-2"
                      entryId={entry.id}
                      initialRepostCount={entry.reposts_count}
                      initialReposted={entry.user_has_reposted}
                      showCount={showCount}
                    />
                    <button
                      onClick={() => openSocialShare(entry)}
                      className={ICON_BUTTON_CLASS}
                      aria-label="Compartir este whisper"
                      title="Compartir"
                    >
                      <Share size={ACTION_ICON_SIZE} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />
                    </button>
                    {isOwn && (
                      <EntryMenu
                        entry={entry}
                        isOpen={showOptionsMenu === entry.id}
                        isDeleteOpen={deleteConfirmation === entry.id}
                        privacyLoading={privacyLoading === entry.id}
                        deleteLoading={deleteLoading}
                        onToggle={() => setShowOptionsMenu(showOptionsMenu === entry.id ? null : entry.id)}
                        onEdit={() => startEditingPost(entry)}
                        onTogglePrivacy={() => togglePostPrivacy(entry)}
                        onAskDelete={() => setDeleteConfirmation(entry.id)}
                        onCancelDelete={() => setDeleteConfirmation(null)}
                        onConfirmDelete={() => handleDeletePost(entry.id)}
                      />
                    )}
                    {isAuthenticated && !isOwn && !entry.guest && entry.user_id && (
                      <div className="ml-auto">
                        <UserSafetyActions
                          targetUserId={entry.user_id}
                          targetName={entry.display_name}
                          entryId={entry.id}
                        />
                      </div>
                    )}
                  </div>
                </article>
              );
            })}

          {visibleEntries.length < totalEntries && (
            <div className="flex justify-center py-6">
              <button
                onClick={loadMore}
                className="min-h-11 px-4 text-meta font-medium underline underline-offset-2 transition-opacity duration-150 active:opacity-60"
                aria-label="Cargar más whispers"
              >
                Ver más
              </button>
            </div>
          )}
        </div>
      )}

      {socialShareModal.isOpen && socialShareModal.entry && (
        <SocialShareModal
          isOpen={socialShareModal.isOpen}
          onClose={() => setSocialShareModal({ isOpen: false, entry: null })}
          entry={socialShareModal.entry}
        />
      )}
    </div>
  );
}
