'use client';

import { useState, useEffect } from 'react';
import { clearWhisperDrafts } from '@/lib/whisper-draft';
import { signOut } from 'next-auth/react';
import { CircleAlert } from 'lucide-react';
import { logger } from '@/lib/logger';

const DELETE_CONFIRMATION_WORD = 'ELIMINAR';
const STATUS_NO_CONTENT = 204;
const ACCOUNT_ENDPOINT = '/api/user/account';
const INPUT_CLASS =
  'w-full px-4 py-3 text-base border border-ink/30 rounded-lg focus:outline-none focus:border-ink transition-colors duration-150 bg-canvas text-ink';

interface DeleteErrorBody {
  readonly error?: string;
  readonly details?: { readonly password?: readonly string[] };
}

async function readDeleteError(response: Response): Promise<DeleteErrorBody> {
  try {
    return (await response.json()) as DeleteErrorBody;
  } catch {
    return {};
  }
}

function DeleteAccountSheet({ onClose }: { readonly onClose: () => void }): React.ReactElement {
  const [requiresPassword, setRequiresPassword] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const loadRequirement = async () => {
      try {
        const response = await fetch(ACCOUNT_ENDPOINT);
        if (response.ok) {
          const data = (await response.json()) as { readonly requiresPassword?: boolean };
          setRequiresPassword(Boolean(data.requiresPassword));
        }
      } catch (loadError) {
        logger.warn('Could not load account deletion requirements', { error: String(loadError) });
      }
    };
    loadRequirement();
  }, []);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deleting) onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [deleting, onClose]);

  const canSubmit =
    confirmation === DELETE_CONFIRMATION_WORD && (!requiresPassword || password.length > 0) && !deleting;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;
    setDeleting(true);
    setError(null);
    try {
      const response = await fetch(ACCOUNT_ENDPOINT, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          requiresPassword ? { confirmation, password } : { confirmation }
        ),
      });
      if (response.status === STATUS_NO_CONTENT) {
        clearWhisperDrafts();
        await signOut({ callbackUrl: '/' });
        return;
      }
      const body = await readDeleteError(response);
      if (body.details?.password) setRequiresPassword(true);
      setError(body.details?.password?.[0] ?? body.error ?? 'No se pudo eliminar la cuenta');
    } catch (deleteError) {
      logger.error('Error deleting account', { error: String(deleteError) });
      setError('Error de conexión. Comprueba tu red e inténtalo de nuevo.');
    }
    setDeleting(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/40">
      <div className="fixed inset-0" aria-hidden="true" onClick={deleting ? undefined : onClose} />
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-account-title"
        onSubmit={handleSubmit}
        className="relative w-full max-w-md max-h-[90vh] overflow-y-auto p-6 rounded-xl shadow-sheet bg-field text-ink"
      >
        <h2 id="delete-account-title" className="text-heading font-semibold mb-3">
          ¿Eliminar tu cuenta?
        </h2>
        <p className="text-sm mb-3">
          Se borrarán para siempre tus whispers, objetivos, hábitos, manifestaciones, mensajes,
          seguidores, iniciativas y notificaciones. Si tienes una suscripción activa, se cancelará
          en el momento.
        </p>
        <p className="text-sm text-ink/70 mb-5">
          No se puede deshacer. Solo conservamos, sin vínculo a tu cuenta, los datos de facturación
          que exige la ley.
        </p>

        <label htmlFor="delete-account-confirmation" className="block text-sm font-medium mb-2">
          Escribe {DELETE_CONFIRMATION_WORD} para confirmar
        </label>
        <input
          id="delete-account-confirmation"
          type="text"
          value={confirmation}
          onChange={event => setConfirmation(event.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          disabled={deleting}
          className={`${INPUT_CLASS} mb-4`}
        />

        {requiresPassword && (
          <>
            <label htmlFor="delete-account-password" className="block text-sm font-medium mb-2">
              Contraseña
            </label>
            <input
              id="delete-account-password"
              type="password"
              value={password}
              onChange={event => setPassword(event.target.value)}
              autoComplete="current-password"
              disabled={deleting}
              className={`${INPUT_CLASS} mb-4`}
            />
          </>
        )}

        {error && (
          <p role="alert" className="flex items-center gap-1.5 mb-4 text-sm font-medium text-ink">
            <CircleAlert className="w-4 h-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            {error}
          </p>
        )}

        <div className="flex justify-end items-center gap-5 pt-4 border-t border-ink/10">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="py-2 text-sm font-medium underline underline-offset-4 text-ink transition-opacity active:opacity-60 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="px-4 py-2 rounded-lg border border-ink text-sm font-medium text-ink transition-colors duration-150 hover:bg-ink/5 active:opacity-60 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {deleting ? 'Eliminando...' : 'Eliminar definitivamente'}
          </button>
        </div>
      </form>
    </div>
  );
}

function DeleteAccountSection(): React.ReactElement {
  const [open, setOpen] = useState(false);

  return (
    <section aria-labelledby="delete-account-heading" className="pt-4 border-t border-ink/10">
      <h3 id="delete-account-heading" className="text-sm font-semibold mb-1 text-ink">
        Eliminar mi cuenta
      </h3>
      <p className="text-meta mb-3 text-ink/70">
        Borra tu cuenta y todos tus datos de forma permanente.
      </p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="px-4 py-2 rounded-lg border border-ink text-sm font-medium text-ink transition-colors duration-150 hover:bg-ink/5 active:opacity-60"
      >
        Eliminar mi cuenta
      </button>
      {open && <DeleteAccountSheet onClose={() => setOpen(false)} />}
    </section>
  );
}

function RadioDot({ checked }: { readonly checked: boolean }): React.ReactElement {
  return (
    <span
      aria-hidden="true"
      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-ink"
    >
      {checked && <span className="h-2 w-2 rounded-full bg-ink" />}
    </span>
  );
}

export default function PrivacyPreferencesPanel(): React.ReactElement {
  const [defaultPostPrivacy, setDefaultPostPrivacy] = useState<'public' | 'private'>('public');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const loadPreferences = async () => {
      try {
        const response = await fetch('/api/user/settings');
        if (response.ok) {
          const data = await response.json();
          setDefaultPostPrivacy(data.defaultPostPrivacy || 'public');
        }
      } catch (error) {
        logger.error('Error loading privacy preferences', { error: String(error) });
      } finally {
        setLoading(false);
      }
    };

    loadPreferences();
  }, []);

  const handlePrivacyChange = async (newValue: 'public' | 'private') => {
    setSaving(true);
    try {
      const response = await fetch('/api/user/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ defaultPostPrivacy: newValue }),
      });

      if (response.ok) {
        setDefaultPostPrivacy(newValue);
      }
    } catch (error) {
      logger.error('Error updating privacy preferences', { error: String(error) });
    } finally {
      setSaving(false);
    }
  };

  const text = 'text-ink';
  const textMuted = 'text-ink/70';
  const bgOption = (isSelected: boolean) =>
    isSelected
      ? 'border-ink'
      : 'border-ink/20';

  if (loading) {
    return (
      <div className="space-y-4">
        <p className={textMuted}>Cargando preferencias...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className={`text-sm font-semibold mb-2 ${text}`}>
          Privacidad de whispers
        </h3>
        <p className={`text-meta mb-3 ${textMuted}`}>
          Elige la privacidad por defecto para tus nuevos whispers
        </p>

        <div role="radiogroup" aria-label="Privacidad por defecto" className="space-y-2">
          <button
            type="button"
            role="radio"
            aria-checked={defaultPostPrivacy === 'public'}
            onClick={() => handlePrivacyChange('public')}
            disabled={saving}
            className={`w-full flex items-center gap-3 p-3 rounded-lg border transition-colors ${bgOption(
              defaultPostPrivacy === 'public'
            )} ${saving ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            <RadioDot checked={defaultPostPrivacy === 'public'} />
            <div className="flex-1 text-left">
              <p className={`text-sm font-medium ${text}`}>Público</p>
              <p className={`text-meta ${textMuted}`}>
                Visible en el feed para otros usuarios
              </p>
            </div>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={defaultPostPrivacy === 'private'}
            onClick={() => handlePrivacyChange('private')}
            disabled={saving}
            className={`w-full flex items-center gap-3 p-3 rounded-lg border transition-colors ${bgOption(
              defaultPostPrivacy === 'private'
            )} ${saving ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            <RadioDot checked={defaultPostPrivacy === 'private'} />
            <div className="flex-1 text-left">
              <p className={`text-sm font-medium ${text}`}>Privado</p>
              <p className={`text-meta ${textMuted}`}>
                Solo visible para ti
              </p>
            </div>
          </button>
        </div>
      </div>

      {saving && (
        <p className={`text-meta ${textMuted}`}>Actualizando...</p>
      )}

      <DeleteAccountSection />
    </div>
  );
}
