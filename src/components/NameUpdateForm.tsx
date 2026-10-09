import { useState, useEffect } from 'react';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useSession } from 'next-auth/react';
import { Check, CircleAlert } from 'lucide-react';
import { logger } from '@/lib/logger';

interface NameUpdateFormProps {
  onNameUpdated?: (newName: string) => void;
  className?: string;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
}

export default function NameUpdateForm({ 
  onNameUpdated, 
  className = '', 
  isExpanded = false,
  onToggleExpand
}: NameUpdateFormProps) {
  const { session } = useAuthSession();
  const { update: updateSession } = useSession();
  const [name, setName] = useState('');
  const [currentName, setCurrentName] = useState('');
  const [bsyId, setBsyId] = useState('');
  const [canUpdate, setCanUpdate] = useState(false);
  const [needsNameInput, setNeedsNameInput] = useState(false);
  const [nextUpdateDate, setNextUpdateDate] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [daysRemaining, setDaysRemaining] = useState<number | null>(null);

  useEffect(() => {
    // Fetch user's name status
    const fetchNameStatus = async () => {
      if (!session?.user?.id) return;
      
      try {
        setLoading(true);
        const response = await fetch('/api/user/name-status');
        
        if (!response.ok) {
          throw new Error('Error al obtener el estado del nombre');
        }
        
        const data = await response.json();
        
        setCurrentName(data.name || '');
        setName(data.name || '');
        setBsyId(session.user.bsy_id || '');
        setCanUpdate(data.canUpdate);
        setNeedsNameInput(data.needsNameInput);
        
        if (data.nextUpdateDate) {
          const nextDate = new Date(data.nextUpdateDate);
          setNextUpdateDate(nextDate);
          
          // Calculate days remaining
          const today = new Date();
          const diffTime = nextDate.getTime() - today.getTime();
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
          setDaysRemaining(diffDays > 0 ? diffDays : 0);
        }
      } catch (err) {
        logger.error('Error al obtener el estado del nombre', { error: String(err) });
        setError('Error al cargar la información de tu nombre');
      } finally {
        setLoading(false);
      }
    };
    
    fetchNameStatus();
  }, [session]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!session?.user?.id) {
      setError('Debes iniciar sesión para actualizar tu nombre');
      return;
    }
    
    if (!canUpdate && !needsNameInput) {
      setError('Solo puedes actualizar tu nombre una vez cada 14 días');
      return;
    }
    
    if (!name.trim()) {
      setError('El nombre no puede estar vacío');
      return;
    }
    
    if (name.trim().length > 50) {
      setError('El nombre no puede exceder los 50 caracteres');
      return;
    }
    
    try {
      setLoading(true);
      setError('');
      setSuccess('');
      
      const response = await fetch('/api/user/update-name', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: name.trim() }),
      });
      
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Error al actualizar el nombre');
      }
      
      const data = await response.json();
      
      setCurrentName(data.name);
      setCanUpdate(false);
      setNeedsNameInput(false);
      const newNextUpdateDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000); // 14 días desde ahora
      setNextUpdateDate(newNextUpdateDate);
      setDaysRemaining(14);
      setSuccess('¡Nombre actualizado correctamente!');
      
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
        }, 1500);
      }
      
      if (onNameUpdated) {
        onNameUpdated(data.name);
      }
      
      // Auto collapse after successful update
      if (onToggleExpand) {
        setTimeout(() => {
          onToggleExpand();
        }, 2000);
      }
    } catch (err) {
      logger.error('Error al actualizar el nombre', { error: String(err) });
      setError(err instanceof Error ? err.message : 'Error al actualizar el nombre');
    } finally {
      setLoading(false);
    }
  };

  if (loading && !currentName) {
    return (
      <div className={`p-4 ${className} text-ink`}>
        Cargando...
      </div>
    );
  }

  // If not expanded, don't render the form
  if (!isExpanded) {
    return null;
  }

  return (
    <div className={`p-6 rounded-lg border border-ink/10 bg-canvas text-ink ${className}`}>
      <h3 className="text-heading font-semibold mb-4">Tu identidad</h3>
      
      <div className="mb-6">
        <p className="text-sm font-medium mb-1 text-ink/70">BSY ID (Permanente)</p>
        <p className="text-heading font-semibold tabular-nums">{bsyId}</p>
      </div>
      
      <form onSubmit={handleSubmit}>
        <div className="mb-6">
          <label htmlFor="name" className="block text-sm font-medium mb-2">
            Nombre de perfil {!canUpdate && !needsNameInput && (
              <span className="font-normal text-meta text-ink/60">
                {daysRemaining === 0 
                  ? '(Disponible hoy)'
                  : daysRemaining === 1 
                    ? '(Bloqueado - Disponible mañana)'
                    : `(Bloqueado - ${daysRemaining} días restantes)`
                }
              </span>
            )}
          </label>
          <input
            type="text"
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={`w-full px-4 py-3 border border-ink/30 rounded-lg focus:outline-none focus:border-ink transition-colors duration-200 bg-field text-ink ${!canUpdate && !needsNameInput ? 'opacity-60 cursor-not-allowed' : ''}`}
            placeholder="Ingresa tu nombre de perfil"
            maxLength={50}
            disabled={!canUpdate && !needsNameInput}
            style={{
              fontSize: '16px', // Prevent zoom on iOS
            }}
          />
          <p className="text-meta mt-2 text-ink/60 tabular-nums">
            {name.length}/50 caracteres
          </p>
        </div>
        
        {(canUpdate || needsNameInput) && (
          <button
            type="submit"
            className={`w-full py-3 px-6 font-medium rounded-lg transition-colors duration-200 flex items-center justify-center gap-2 ${
              loading
                ? 'opacity-60 cursor-not-allowed' 
                : 'hover:bg-ink-hover active:opacity-60'
            } bg-ink text-canvas`}
            disabled={loading}
          >
            {loading ? 'Actualizando...' : 'Actualizar nombre'}
          </button>
        )}
        
        {!canUpdate && !needsNameInput && nextUpdateDate && (
          <p className="text-sm text-ink/70 mb-4">
            {daysRemaining === 0 
              ? 'Podrás actualizar tu nombre hoy mismo'
              : daysRemaining === 1 
                ? 'Podrás actualizar tu nombre mañana'
                : `Podrás actualizar tu nombre en ${daysRemaining} días`
            }
          </p>
        )}
        
        {error && (
          <p role="alert" className="mt-4 flex items-center gap-1.5 font-medium">
            <CircleAlert className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            {error}
          </p>
        )}
        
        {success && (
          <p role="status" className="mt-4 flex items-center gap-1.5">
            <Check className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            {success}
          </p>
        )}
      </form>
    </div>
  );
} 