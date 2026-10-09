'use client';

import { useState, useEffect } from 'react';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useRouter } from 'next/navigation';
import WhisperForm from '@/components/WhisperForm';
import DailyQuote from '@/components/DailyQuote';
import Link from 'next/link';
import { useDailyPostStatus } from '@/hooks/useDailyPostStatus';
import { isDaytimeHour } from '@/lib/theme';

// Real time of day (message slot). The visual theme comes from ThemeContext.
const useIsDaytime = () => {
  const [isDay, setIsDay] = useState(true);
  
  useEffect(() => {
    const checkTimeOfDay = () => {
      const now = new Date();
      const hour = now.getHours();
      setIsDay(isDaytimeHour(hour));
    };
    
    checkTimeOfDay();
    const interval = setInterval(checkTimeOfDay, 60000);
    
    return () => clearInterval(interval);
  }, []);
  
  return isDay;
};

interface ReminderState {
  readonly hasDayPost: boolean;
  readonly hasNightPost: boolean;
  readonly isDaytime: boolean;
}

function getReminderMessage({ hasDayPost, hasNightPost, isDaytime }: ReminderState): string | null {
  if (!hasDayPost && !hasNightPost) {
    return `Aún no has compartido tus whispers de hoy. Empieza con tu reflexión ${isDaytime ? 'matutina' : 'nocturna'}.`;
  }
  if (isDaytime && !hasDayPost) {
    return 'Te falta tu whisper de día. ¿Qué objetivos o logros quieres compartir?';
  }
  if (!isDaytime && !hasNightPost) {
    return 'Te falta tu whisper de noche. ¿Qué reflexiones o aprendizajes tienes para hoy?';
  }
  if (isDaytime && !hasNightPost) {
    return 'Ya tienes tu whisper de día. Vuelve por la noche para tu reflexión nocturna.';
  }
  if (!isDaytime && !hasDayPost) {
    return 'Ya tienes tu whisper de noche. No olvides tu whisper matutino para mañana.';
  }
  return null;
}

export default function CreatePage() {
  const { session, status } = useAuthSession();
  const [isGuest, setIsGuest] = useState(false);
  const router = useRouter();
  const isDaytime = useIsDaytime();
  const { hasDayPost, hasNightPost, contextualMissingCount, loading: statusLoading } = useDailyPostStatus();
  
  useEffect(() => {
    const guestMode = sessionStorage.getItem('isGuest') === 'true';
    setIsGuest(guestMode);
    
    // Clear guest posting state when user is authenticated
    if (session?.user?.id && guestMode) {
      sessionStorage.removeItem('isGuest');
      sessionStorage.removeItem('guestHasPosted');
      sessionStorage.removeItem('guestName');
      setIsGuest(false);
    }
  }, [session]);

  // Redirect to login if not authenticated and not guest
  useEffect(() => {
    if (status === 'loading') return;
    
    // Only redirect if we're sure the user is not a guest
    const currentGuestMode = sessionStorage.getItem('isGuest') === 'true';
    if (!session && !currentGuestMode) {
      router.push('/login');
    }
  }, [session, status, router]);

  if (status === 'loading') {
    return (
      <div role="status" aria-label="Cargando" className="mx-auto min-h-screen w-full max-w-[600px] bg-canvas px-4 py-8 text-ink">
        <div className="h-5 w-32 animate-pulse rounded bg-ink/5" />
      </div>
    );
  }

  const currentGuestMode = sessionStorage.getItem('isGuest') === 'true';
  if (!session && !currentGuestMode) {
    return null;
  }

  const reminder = session && !isGuest && !statusLoading && contextualMissingCount > 0
    ? getReminderMessage({ hasDayPost, hasNightPost, isDaytime })
    : null;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="mx-auto max-w-[600px] px-4 pb-8 pt-4">
        <header className="mb-6 flex items-center justify-between">
          <h1 className="text-title font-semibold">Crear whisper</h1>
          {!session && (
            <Link
              href="/login"
              className="text-meta font-medium underline underline-offset-2 transition-opacity duration-150 active:opacity-60"
            >
              Iniciar sesión
            </Link>
          )}
        </header>

        {reminder && <p className="mb-4 text-meta text-ink/70">{reminder}</p>}

        <WhisperForm />

        <details className="mt-8 border-t border-ink/10 py-3">
          <summary className="min-h-11 cursor-pointer py-2 text-meta text-ink/70">
            Cómo funcionan los dos whispers al día
          </summary>
          <div className="space-y-3 pt-2 text-sm">
            <p>
              <span className="font-medium">Día.</span>{' '}
              <span className="text-ink/70">Objetivos y metas, planes y proyectos, logros del día, momentos de gratitud.</span>
            </p>
            <p>
              <span className="font-medium">Noche.</span>{' '}
              <span className="text-ink/70">Reflexiones profundas, pensamientos íntimos, aprendizajes del día, sueños y aspiraciones.</span>
            </p>
            <p className="text-meta text-ink/60">
              Los whispers de día pueden incluir objetivos que puedes marcar como completados.
            </p>
          </div>
        </details>

        <DailyQuote />

        <footer className="mt-10 text-center text-meta text-ink/60">
          <p>Usamos datos anónimos para hábitos, no compartimos con terceros.</p>
        </footer>
      </div>
    </div>
  );
}
