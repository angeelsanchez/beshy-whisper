'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuthSession } from '@/hooks/useAuthSession';
import { logger } from '@/lib/logger';
import { X } from 'lucide-react';
import { fetchOwnEntries } from '@/lib/own-entries-client';

interface Objective {
  readonly id: string;
  readonly text: string;
  readonly done: boolean;
}

/**
 * La anon key solo ve objetivos de whispers públicos: los de un whisper
 * privado propio se leen por API (sesión + user_id del servidor).
 */
async function loadObjectives(entryId: string, viaOwnApi: boolean): Promise<Objective[]> {
  if (viaOwnApi) {
    const { entries } = await fetchOwnEntries({ fields: 'list', entryId, limit: 1 });
    return entries[0]?.objectives.map(({ id, text, done }) => ({ id, text, done })) ?? [];
  }
  const { data, error } = await supabase
    .from('objectives')
    .select('id, text, done')
    .eq('entry_id', entryId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
}

const INITIAL_VISIBLE_OBJECTIVES = 5;

interface ObjectivesListProps {
  entryId: string;
  authorId: string | null;
  isEditing?: boolean; // Nuevo prop para indicar si el post está en modo edición
  /** El whisper es privado: solo su autor puede leer sus objetivos (por API). */
  isPrivate?: boolean;
}

interface ObjectiveEditState {
  [key: string]: string; // objectiveId -> editedText
}

export default function ObjectivesList({ entryId, authorId, isEditing = false, isPrivate = false }: ObjectivesListProps) {
  const [objectives, setObjectives] = useState<Objective[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [newObjectiveText, setNewObjectiveText] = useState('');
  const [showAllObjectives, setShowAllObjectives] = useState(false);
  const [editingObjectiveId, setEditingObjectiveId] = useState<string | null>(null);
  const [editedTexts, setEditedTexts] = useState<ObjectiveEditState>({});
  const { session } = useAuthSession();
  
  // Verificar si el usuario actual es el autor del post
  const isAuthor = session?.user?.id === authorId;
  const readsViaOwnApi = isAuthor && isPrivate;
  
  // Verificar si es un post temporal (recién creado)
  const isTemporaryPost = entryId.startsWith('temp-');
  
  // Cargar objetivos
  useEffect(() => {
    // Si es un post temporal, no intentamos cargar objetivos aún
    if (isTemporaryPost) {
      setLoading(false);
      return;
    }
    
    const fetchObjectives = async () => {
      try {
        setLoading(true);
        
        setObjectives(await loadObjectives(entryId, readsViaOwnApi));
        setError(null); // Limpiar cualquier error previo
      } catch (err) {
        logger.error('Error al cargar objetivos', { error: String(err) });
        
        // Si hay error y aún no hemos intentado muchas veces, programamos un reintento
        if (retryCount < 3) {
          setRetryCount(prev => prev + 1);
          
          // Programar un reintento después de un tiempo
          setTimeout(() => {
            // Usar una función para asegurarnos de tener el valor más reciente de retryCount
            setRetryCount(currentRetryCount => {
              // Solo si aún estamos por debajo del límite
              if (currentRetryCount < 3) {
                fetchObjectives(); // Reintentar cargar los objetivos
              }
              return currentRetryCount;
            });
          }, 1000 * (retryCount + 1)); // Incrementar el tiempo entre reintentos
          
          // No mostrar error al usuario durante los reintentos
          setError(null);
        } else {
          // Después de varios intentos fallidos, mostramos un mensaje más amigable
          setError('No hay objetivos disponibles en este momento');
        }
      } finally {
        setLoading(false);
      }
    };
    
    fetchObjectives();
  }, [entryId, isTemporaryPost, retryCount, readsViaOwnApi]);
  
  // Actualizar estado de un objetivo (completado/pendiente)
  const toggleObjectiveStatus = async (objectiveId: string, currentStatus: boolean) => {
    if (!isAuthor) return;
    
    try {
      // Actualizar optimistamente en la UI
      setObjectives(prev => 
        prev.map(obj => 
          obj.id === objectiveId ? { ...obj, done: !currentStatus } : obj
        )
      );
      
      // Actualizar en la base de datos usando la API
      const response = await fetch('/api/objectives', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          objectiveId,
          done: !currentStatus
        }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Error al actualizar objetivo');
      }
    } catch (err) {
      logger.error('Error al actualizar objetivo', { error: String(err) });
      // Revertir el cambio en la UI si hay error
      setObjectives(prev => 
        prev.map(obj => 
          obj.id === objectiveId ? { ...obj, done: currentStatus } : obj
        )
      );
      setError('No se pudo actualizar el objetivo');
      
      // Limpiar mensaje de error después de 3 segundos
      setTimeout(() => setError(null), 3000);
    }
  };
  
  // Eliminar un objetivo
  const deleteObjective = async (objectiveId: string) => {
    if (!isAuthor || !isEditing) return; // Solo permitir eliminar en modo edición
    
    try {
      // Eliminar optimistamente de la UI
      setObjectives(prev => prev.filter(obj => obj.id !== objectiveId));
      
      // Eliminar de la base de datos usando la API
      const response = await fetch(`/api/objectives?objectiveId=${objectiveId}`, {
        method: 'DELETE',
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Error al eliminar objetivo');
      }
    } catch (err) {
      logger.error('Error al eliminar objetivo', { error: String(err) });
      // Recargar los objetivos si hay error
      setObjectives(await loadObjectives(entryId, readsViaOwnApi).catch(() => []));
      setError('No se pudo eliminar el objetivo');
      
      // Limpiar mensaje de error después de 3 segundos
      setTimeout(() => setError(null), 3000);
    }
  };
  
  // Actualizar el texto de un objetivo existente
  const updateObjectiveText = async (objectiveId: string, newText: string) => {
    if (!isAuthor || !isEditing || !newText.trim()) return;

    try {
      // Actualizar optimistamente en la UI
      setObjectives(prev =>
        prev.map(obj =>
          obj.id === objectiveId ? { ...obj, text: newText.trim() } : obj
        )
      );

      // Actualizar en la base de datos usando la API
      const response = await fetch('/api/objectives', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          objectiveId,
          text: newText.trim(),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Error al actualizar objetivo');
      }
    } catch (err) {
      logger.error('Error al actualizar objetivo', { error: String(err) });
      setError('No se pudo actualizar el objetivo');

      // Recargar los objetivos si hay error
      setObjectives(await loadObjectives(entryId, readsViaOwnApi).catch(() => []));

      // Limpiar mensaje de error después de 3 segundos
      setTimeout(() => setError(null), 3000);
    }
  };

  // Añadir un nuevo objetivo
  const addNewObjective = async () => {
    if (!isAuthor || !isEditing || !newObjectiveText.trim()) return;

    try {
      // Crear el nuevo objetivo usando la API
      const response = await fetch('/api/objectives', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          entryId,
          text: newObjectiveText.trim(),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Error al crear objetivo');
      }

      const data = await response.json();

      // Añadir el nuevo objetivo a la lista local
      if (data.objective) {
        setObjectives(prev => [...prev, data.objective as Objective]);
        setNewObjectiveText(''); // Limpiar el campo de texto
      }
    } catch (err) {
      logger.error('Error al añadir objetivo', { error: String(err) });
      setError('No se pudo añadir el objetivo');

      // Limpiar mensaje de error después de 3 segundos
      setTimeout(() => setError(null), 3000);
    }
  };
  
  // Si es un post temporal, no mostramos nada
  if (isTemporaryPost) {
    return null;
  }
  
  // Si está cargando, no mostramos nada para evitar parpadeos
  if (loading) {
    return null;
  }
  
  // Si hay error, no mostramos nada para posts recién creados
  if (error) {
    return null; // Simplemente no mostramos nada en caso de error
  }
  
  // Si no hay objetivos, no mostramos nada
  if (objectives.length === 0) {
    return null;
  }

  const visibleObjectives = showAllObjectives ? objectives : objectives.slice(0, INITIAL_VISIBLE_OBJECTIVES);
  const hasMoreObjectives = objectives.length > INITIAL_VISIBLE_OBJECTIVES;

  return (
    <div className="mt-3">
      <h4 className="mb-1 text-meta font-medium text-ink/70">Objetivos</h4>
      <ul className="border-t border-ink/10">
        {visibleObjectives.map((objective) => (
          <li
            key={objective.id}
            className="flex min-h-11 items-center gap-3 border-b border-ink/10 py-1"
          >
            <input
              type="checkbox"
              checked={objective.done}
              onChange={() => isAuthor && toggleObjectiveStatus(objective.id, objective.done)}
              disabled={!isAuthor || (isAuthor && isEditing && editingObjectiveId === objective.id)}
              aria-label={objective.text}
              className={`h-5 w-5 shrink-0 accent-ink ${isAuthor ? 'cursor-pointer' : 'cursor-not-allowed'}`}
            />

            {isAuthor && isEditing && editingObjectiveId === objective.id ? (
              <input
                type="text"
                value={editedTexts[objective.id] ?? objective.text}
                onChange={(e) => setEditedTexts(prev => ({ ...prev, [objective.id]: e.target.value }))}
                onBlur={() => {
                  const newText = editedTexts[objective.id] ?? objective.text;
                  if (newText.trim() && newText !== objective.text) {
                    updateObjectiveText(objective.id, newText.trim());
                  }
                  setEditingObjectiveId(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const newText = editedTexts[objective.id] ?? objective.text;
                    if (newText.trim() && newText !== objective.text) {
                      updateObjectiveText(objective.id, newText.trim());
                    }
                    setEditingObjectiveId(null);
                  }
                  if (e.key === 'Escape') {
                    setEditingObjectiveId(null);
                  }
                }}
                autoFocus
                className="flex-grow rounded-lg border border-ink/20 bg-field p-2 text-sm focus:border-ink focus:outline-none"
              />
            ) : (
              <button
                type="button"
                className={`flex-grow break-words py-2 text-left text-sm ${objective.done ? 'text-ink/70 line-through' : ''} ${isAuthor && isEditing ? 'cursor-pointer' : ''}`}
                onClick={() => isAuthor && isEditing && setEditingObjectiveId(objective.id)}
                disabled={!isAuthor || !isEditing}
                title={isAuthor && isEditing ? 'Pulsa para editar' : undefined}
              >
                {objective.text}
              </button>
            )}

            {isAuthor && isEditing && editingObjectiveId !== objective.id && (
              <button
                onClick={() => deleteObjective(objective.id)}
                className="rounded-full p-2 text-ink/70 transition-opacity duration-150 hover:text-ink active:opacity-60"
                aria-label="Eliminar objetivo"
              >
                <X size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>

      {hasMoreObjectives && (
        <button
          type="button"
          onClick={() => setShowAllObjectives(!showAllObjectives)}
          className="mt-2 min-h-11 text-meta font-medium underline underline-offset-2 transition-opacity duration-150 active:opacity-60"
        >
          {showAllObjectives ? 'Ver menos' : 'Ver más'}
        </button>
      )}

      {isAuthor && isEditing && (
        <div className="mt-3 flex gap-2">
          <input
            type="text"
            value={newObjectiveText}
            onChange={(e) => setNewObjectiveText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newObjectiveText.trim()) {
                addNewObjective();
              }
              if (e.key === 'Escape') {
                setNewObjectiveText('');
              }
            }}
            placeholder="Nuevo objetivo…"
            aria-label="Nuevo objetivo"
            className="flex-grow rounded-lg border border-ink/20 bg-field p-2 text-sm focus:border-ink focus:outline-none"
          />
          <button
            type="button"
            onClick={addNewObjective}
            disabled={!newObjectiveText.trim()}
            className="rounded-lg bg-ink px-3 py-2 text-sm font-medium text-canvas transition-opacity duration-150 active:opacity-60 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Añadir
          </button>
        </div>
      )}
    </div>
  );
}
