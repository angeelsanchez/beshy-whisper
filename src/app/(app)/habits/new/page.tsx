'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useHabits } from '@/hooks/useHabits';
import HabitWizard from '@/components/HabitWizard';
import type { HabitWizardData } from '@/components/HabitWizard';

export default function NewHabitPage(): React.ReactElement | null {
  const router = useRouter();
  const { session, isLoading } = useAuthSession();
  const { createHabit } = useHabits();

  const handleSubmit = useCallback(async (data: HabitWizardData): Promise<boolean> => {
    const habit = await createHabit(data);
    return habit !== null;
  }, [createHabit]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <p className="text-sm text-ink/60">
          Cargando...
        </p>
      </div>
    );
  }

  if (!session) {
    router.replace('/login');
    return null;
  }

  return <HabitWizard mode="create" onSubmit={handleSubmit} />;
}
