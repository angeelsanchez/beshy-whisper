import { useState, useEffect, useRef } from 'react';
import { CircleAlert } from 'lucide-react';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useSession } from 'next-auth/react';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { logger } from '@/lib/logger';

interface NameInputModalProps {
  onClose: () => void;
}

export default function NameInputModal({ onClose }: Readonly<NameInputModalProps>) {
  const { session } = useAuthSession();
  const { update: updateSession } = useSession();
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [needsNameInput, setNeedsNameInput] = useState(false);
  const [bsyId, setBsyId] = useState('');
  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(modalRef, { isActive: needsNameInput, onClose });

  useEffect(() => {
    // Check if user needs to set their name
    const checkNameStatus = async () => {
      if (!session?.user?.id) return;
      
      try {
        const response = await fetch('/api/user/name-status');
        
        if (!response.ok) {
          throw new Error('Failed to fetch name status');
        }
        
        const data = await response.json();
        
        setName(data.name || '');
        setBsyId(session.user.bsy_id || '');
        setNeedsNameInput(data.needsNameInput);
        
        // If user doesn't need to set their name, close the modal
        if (!data.needsNameInput) {
          onClose();
        }
      } catch (err) {
        logger.error('Error checking name status', { error: String(err) });
      }
    };
    
    checkNameStatus();
  }, [session, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!session?.user?.id) {
      setError('You must be logged in to set your name');
      return;
    }
    
    if (!name.trim()) {
      setError('Name cannot be empty');
      return;
    }
    
    if (name.trim().length > 50) {
      setError('Name cannot exceed 50 characters');
      return;
    }
    
    try {
      setLoading(true);
      setError('');
      
      const response = await fetch('/api/user/update-name', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: name.trim() }),
      });
      
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to update name');
      }
      
      const data = await response.json();
      
      // Actualizar la sesión de NextAuth para reflejar el cambio de nombre
      if (session?.user) {
        await updateSession({
          ...session,
          user: {
            ...session.user,
            name: data.name
          }
        });
        
        // Forzar recarga de la página para actualizar el nombre en todos los componentes
        setTimeout(() => {
          window.location.reload();
        }, 1000);
      }
      
      // Close the modal on success
      onClose();
    } catch (err) {
      logger.error('Error updating name', { error: String(err) });
      setError(err instanceof Error ? err.message : 'Failed to update name');
    } finally {
      setLoading(false);
    }
  };

  // Don't render the modal if user doesn't need to set their name
  if (!needsNameInput) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-ink/40" aria-hidden="true" onClick={onClose} />
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="name-modal-title"
        className="relative rounded-xl shadow-sheet max-w-md w-full p-6 bg-field text-ink"
      >
        <h2 id="name-modal-title" className="text-heading font-semibold mb-6">Completa tu perfil</h2>

        <div className="mb-6">
          <p className="text-sm font-medium mb-1 text-ink/70">Tu identificador único</p>
          <p className="text-heading font-semibold tabular-nums">{bsyId}</p>
          <p className="text-meta text-ink/70 mt-1">Este identificador es permanente y no se puede cambiar.</p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="mb-6">
            <label htmlFor="modal-name" className="block text-sm font-medium mb-2">
              ¿Cómo quieres que te llamemos?
            </label>
            <input
              type="text"
              id="modal-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-3 border border-ink/30 rounded-lg focus:outline-none focus:border-ink transition-colors duration-200 bg-field text-ink"
              placeholder="Escribe tu nombre"
              maxLength={50}
              aria-required="true"
              aria-describedby={error ? 'name-modal-error' : undefined}
              style={{
                fontSize: '16px',
              }}
            />
            <p className="text-meta mt-2 text-ink/70 tabular-nums">
              {name.length}/50 caracteres
            </p>
          </div>

          {error && (
            <p id="name-modal-error" role="alert" className="mb-4 flex items-center gap-1.5 font-medium">
              <CircleAlert className="w-4 h-4 shrink-0" strokeWidth={1.5} />
              {error}
            </p>
          )}

          <div className="flex flex-col sm:flex-row justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-3 font-medium underline underline-offset-4 transition-opacity active:opacity-60 text-ink disabled:opacity-60"
              disabled={loading}
            >
              Omitir
            </button>
            <button
              type="submit"
              className={`px-6 py-3 font-medium rounded-lg transition-colors duration-200 flex items-center justify-center gap-2 ${
                loading
                  ? 'opacity-60 cursor-not-allowed'
                  : 'hover:bg-ink-hover active:opacity-60'
              } bg-ink text-canvas`}
              disabled={loading}
            >
              {loading ? 'Guardando...' : 'Guardar nombre'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
} 