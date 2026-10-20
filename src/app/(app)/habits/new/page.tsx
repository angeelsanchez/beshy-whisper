'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useHabits } from '@/hooks/useHabits';
import HabitWizard from '@/components/HabitWizard';
import type { HabitWizardData } from '@/components/HabitWizard';
import UpgradePrompt from '@/components/UpgradePrompt';

export default function NewHabitPage(): React.ReactElement | null {
  const router = useRouter();
  const { session, isLoading } = useAuthSession();
  const { createHabit, upgradeMessage, clearUpgradeMessage } = useHabits();

  const handleSubmit = useCallback(async (data: HabitWizardData): Promise<boolean | 'handled'> => {
    const result = await createHabit(data);
    if (result === 'upgrade') return 'handled';
    return result !== null;
  }, [createHabit]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <p className="text-sm text-ink/70">
          Cargando...
        </p>
      </div>
    );
  }

  if (!session) {
    router.replace('/login');
    return null;
  }

  return (
    <>
      <HabitWizard mode="create" onSubmit={handleSubmit} />
      <UpgradePrompt open={upgradeMessage !== null} onClose={clearUpgradeMessage} message={upgradeMessage ?? undefined} />
    </>
  );
}
