'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { X, Loader2, CircleAlert } from 'lucide-react';
import type { Habit } from '@/hooks/useHabits';
import Avatar from '@/components/Avatar';
import AppIcon from '@/components/AppIcon';

const DEBOUNCE_MS = 300;
const MIN_SEARCH_LENGTH = 2;

interface SearchedUser {
  id: string;
  name: string | null;
  alias: string;
  profile_photo_url: string | null;
}

interface HabitLinkRequestModalProps {
  readonly isOpen: boolean;
  readonly myHabits: Habit[];
  readonly preSelectedHabitId?: string;
  readonly onClose: () => void;
  readonly onSubmit: (responderId: string, habitId: string, message?: string) => Promise<boolean>;
}

export default function HabitLinkRequestModal({
  isOpen,
  myHabits,
  preSelectedHabitId,
  onClose,
  onSubmit,
}: HabitLinkRequestModalProps): React.ReactElement | null {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchedUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedUser, setSelectedUser] = useState<SearchedUser | null>(null);
  const [selectedHabitId, setSelectedHabitId] = useState(preSelectedHabitId ?? '');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const preSelectedHabit = preSelectedHabitId
    ? myHabits.find(h => h.id === preSelectedHabitId)
    : null;

  const performSearch = useCallback(async (query: string): Promise<void> => {
    if (query.trim().length < MIN_SEARCH_LENGTH) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    setError('');
    try {
      const res = await fetch(`/api/users/search?q=${encodeURIComponent(query.trim())}`);
      if (!res.ok) {
        setError('Error al buscar usuarios');
        return;
      }
      const data = await res.json();
      setSearchResults(data.users ?? []);
    } catch {
      setError('Error de conexión');
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    if (searchQuery.trim().length >= MIN_SEARCH_LENGTH) {
      debounceRef.current = setTimeout(() => {
        performSearch(searchQuery);
      }, DEBOUNCE_MS);
    } else {
      setSearchResults([]);
    }

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [searchQuery, performSearch]);

  useEffect(() => {
    if (preSelectedHabitId) {
      setSelectedHabitId(preSelectedHabitId);
    }
  }, [preSelectedHabitId]);

  if (!isOpen) return null;

  const bg = 'bg-canvas';
  const text = 'text-ink';
  const inputBg = 'bg-field border-ink/20 placeholder:text-ink/60';

  const handleSubmit = async (): Promise<void> => {
    if (!selectedUser || !selectedHabitId) return;
    setSubmitting(true);
    setError('');
    const success = await onSubmit(
      selectedUser.id,
      selectedHabitId,
      message.trim() || undefined
    );
    setSubmitting(false);
    if (success) {
      handleClose();
    } else {
      setError('No se pudo enviar la solicitud');
    }
  };

  const handleClose = (): void => {
    setSearchQuery('');
    setSearchResults([]);
    setSelectedUser(null);
    setSelectedHabitId(preSelectedHabitId ?? '');
    setMessage('');
    setError('');
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-40" onClick={handleClose} aria-hidden="true" />
      <div className={`fixed inset-x-4 top-1/2 -translate-y-1/2 max-w-md mx-auto z-50 rounded-xl shadow-sheet p-5 ${bg} ${text}`}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-heading font-semibold">
            Vincular hábito
          </h3>
          <button onClick={handleClose} className="p-1 rounded-lg transition-opacity active:opacity-60" aria-label="Cerrar">
            <X className="w-5 h-5" strokeWidth={1.5} />
          </button>
        </div>

        {preSelectedHabit && (
          <div className="flex items-center gap-2 p-2.5 mb-4 rounded-lg border border-ink/10">
            {preSelectedHabit.icon && (
              <AppIcon identifier={preSelectedHabit.icon} className="w-[18px] h-[18px] flex-shrink-0" />
            )}
            <span className="text-sm font-medium">{preSelectedHabit.name}</span>
          </div>
        )}

        {!selectedUser ? (
          <div>
            <div className="mb-3">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar usuario por nombre o alias..."
                className={`w-full text-sm p-2.5 rounded-lg border ${inputBg} ${text}`}
                autoFocus
              />
              {searching && (
                <div className="flex items-center justify-center py-2">
                  <Loader2 className="w-4 h-4 animate-spin text-ink/70" strokeWidth={1.5} />
                </div>
              )}
            </div>

            <div className="max-h-48 overflow-y-auto space-y-1">
              {searchResults.map(user => (
                <button
                  key={user.id}
                  onClick={() => setSelectedUser(user)}
                  className="flex items-center gap-2.5 w-full p-2.5 rounded-lg text-left text-sm transition-colors hover:bg-ink/5 active:opacity-60"
                >
                  <Avatar src={user.profile_photo_url} name={user.name || user.alias} size="sm" />
                  <div className="flex-1 min-w-0">
                    <span className="font-medium block truncate">{user.name || user.alias}</span>
                    <span className="text-meta text-ink/70 block truncate">{user.alias}</span>
                  </div>
                </button>
              ))}
              {searchResults.length === 0 && searchQuery.length >= MIN_SEARCH_LENGTH && !searching && (
                <p className="text-center text-meta text-ink/70 py-4">No se encontraron usuarios</p>
              )}
              {searchQuery.length > 0 && searchQuery.length < MIN_SEARCH_LENGTH && (
                <p className="text-center text-meta text-ink/70 py-4">Escribe al menos {MIN_SEARCH_LENGTH} caracteres</p>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-ink/5">
              <Avatar src={selectedUser.profile_photo_url} name={selectedUser.name || selectedUser.alias} size="sm" />
              <span className="text-sm font-medium flex-1">{selectedUser.name || selectedUser.alias}</span>
              <button
                onClick={() => setSelectedUser(null)}
                className="text-meta text-ink/70 transition-opacity active:opacity-60"
              >
                Cambiar
              </button>
            </div>

            {!preSelectedHabitId && (
              <div>
                <label htmlFor="link-habit-select" className="text-meta font-medium mb-1 block text-ink/70">
                  Tu hábito a vincular
                </label>
                <select
                  id="link-habit-select"
                  value={selectedHabitId}
                  onChange={(e) => setSelectedHabitId(e.target.value)}
                  className={`w-full text-sm p-2.5 rounded-lg border ${inputBg} ${text}`}
                >
                  <option value="">Selecciona un hábito...</option>
                  {myHabits.map(h => (
                    <option key={h.id} value={h.id}>{h.name}</option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="link-message" className="text-meta font-medium mb-1 block text-ink/70">
                Mensaje (opcional)
              </label>
              <input
                id="link-message"
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Ej: ¿Hacemos gym juntos?"
                maxLength={200}
                className={`w-full text-sm p-2.5 rounded-lg border ${inputBg} ${text}`}
              />
            </div>

            {error && (
              <p role="alert" className="flex items-start gap-2 text-sm font-medium text-ink">
                <CircleAlert className="w-[18px] h-[18px] flex-shrink-0" strokeWidth={1.5} />
                {error}
              </p>
            )}

            <button
              onClick={handleSubmit}
              disabled={submitting || !selectedHabitId}
              className="w-full py-2.5 rounded-lg text-sm font-semibold transition-opacity bg-ink text-canvas active:opacity-60 disabled:opacity-40 flex items-center justify-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />}
              Enviar solicitud
            </button>
          </div>
        )}
      </div>
    </>
  );
}
