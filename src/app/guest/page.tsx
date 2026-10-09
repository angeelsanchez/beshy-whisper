'use client';

import { useState } from 'react';
import { GoogleReCaptchaProvider, useGoogleReCaptcha } from 'react-google-recaptcha-v3';
import { CircleAlert } from 'lucide-react';
import { logger } from '@/lib/logger';

function GuestForm() {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [isNavigating, setIsNavigating] = useState(false);
  const { executeRecaptcha } = useGoogleReCaptcha();

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();

    if (isNavigating) {
      return;
    }

    if (!name.trim()) {
      setError('Por favor ingresa tu nombre');
      return;
    }

    if (!executeRecaptcha) {
      setError('reCAPTCHA no disponible');
      return;
    }

    setIsNavigating(true);

    try {
      await executeRecaptcha('guest_mode');

      try {
        sessionStorage.setItem('guestName', name);
        sessionStorage.setItem('isGuest', 'true');

        window.location.href = '/';
      } catch (storageErr) {
        logger.error('Error saving to sessionStorage', { error: String(storageErr) });
        window.location.href = '/';
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Ha ocurrido un error');
      setIsNavigating(false);
    }
  };

  return (
    <div className="w-full max-w-md">
      <h2 className="border-b border-ink/10 pb-3 text-center text-heading font-semibold">
        Modo invitado
      </h2>

      <div className="py-8">
        <p className="mb-6 text-center text-ink/70">
          Puedes publicar un susurro sin crear una cuenta.
          <br />
          <span className="text-meta text-ink/70">Límite: 1 susurro por sesión</span>
        </p>

        {error && (
          <div role="alert" className="mb-6 flex items-start gap-2 font-medium">
            <CircleAlert size={18} strokeWidth={1.5} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="mb-6">
            <label htmlFor="name" className="mb-1 block text-meta font-medium">
              Tu nombre
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-ink/10 bg-field px-4 py-3 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
              required
              disabled={isNavigating}
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-full bg-ink px-4 py-3 font-medium text-canvas transition-colors hover:bg-ink-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60 disabled:opacity-40"
            disabled={isNavigating}
          >
            {isNavigating ? 'Procesando...' : 'Continuar como invitado'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => window.location.href = '/login'}
            className="text-meta text-ink/70 underline underline-offset-4 transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 disabled:opacity-40"
            disabled={isNavigating}
          >
            Volver a iniciar sesión
          </button>
        </div>
      </div>
    </div>
  );
}

export default function GuestPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas p-4 text-ink">
      <div className="mb-2 flex flex-col items-center justify-center gap-3">
        <img
          src="/logo-bw.svg"
          alt="BESHY"
          width={120}
          height={120}
          className="h-16 w-auto"
          style={{ filter: 'var(--tint-ink)' }}
        />
        <img
          src="/Whisper.svg"
          alt="Whisper"
          width={300}
          height={80}
          className="h-12 w-auto"
          style={{ filter: 'var(--tint-ink)' }}
        />
      </div>
      <p className="mb-10 font-reading text-ink/70">Susurra tu progreso en silencio.</p>

      <GoogleReCaptchaProvider
        reCaptchaKey={process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || ''}
        scriptProps={{
          async: true,
          defer: true,
          appendTo: 'head',
        }}
      >
        <GuestForm />
      </GoogleReCaptchaProvider>

      <p className="mt-8 max-w-md text-center text-meta text-ink/70">
        Usamos datos anónimos para hábitos, no compartimos con terceros.
      </p>
    </div>
  );
}
