'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useHabits } from '@/hooks/useHabits';
import { useHabitLimit } from '@/hooks/useHabitLimit';
import HabitWizard from '@/components/HabitWizard';
import type { HabitWizardData } from '@/components/HabitWizard';
import UpgradePrompt from '@/components/UpgradePrompt';
import { getHabitLimitMessage, getHabitLimitTitle, isHabitLimitReached } from '@/lib/habit-limit';
import { clearHabitDraft, habitDraftToInitialData, readHabitDraft, saveHabitDraft } from '@/lib/habit-draft';

const HABITS_PATH = '/habits';
const DRAFT_SAVED_NOTE = 'Hemos guardado este hábito como borrador: lo recuperarás al volver a «Nuevo hábito».';

/** `undefined` mientras no se ha leído el almacenamiento; `null` si no hay borrador. */
type DraftState = HabitWizardData | null | undefined;

interface DraftNoticeProps {
  readonly onDiscard: () => void;
}

function DraftNotice({ onDiscard }: DraftNoticeProps): React.ReactElement {
  return (
    <p className="mt-6 flex flex-wrap items-center gap-x-3 text-meta text-ink/70">
      Borrador recuperado
      <button
        type="button"
        onClick={onDiscard}
        className="min-h-[44px] underline underline-offset-4 transition-opacity hover:text-ink active:opacity-60"
      >
        Descartar
      </button>
    </p>
  );
}

function Loading(): React.ReactElement {
  return (
    <div className="min-h-screen flex items-center justify-center bg-canvas">
      <p className="text-sm text-ink/70">Cargando...</p>
    </div>
  );
}

export default function NewHabitPage(): React.ReactElement | null {
  const router = useRouter();
  const { session, isLoading } = useAuthSession();
  const userId = session?.user?.id ?? null;
  const { createHabit, upgradeMessage, clearUpgradeMessage } = useHabits();
  const { status: limitStatus, loading: limitLoading } = useHabitLimit(Boolean(userId));
  const [draft, setDraft] = useState<DraftState>(undefined);
  const [wizardKey, setWizardKey] = useState(0);
  // Decided once on open: a refresh after this page creates a habit must not swap the wizard for the sheet.
  const [blockedOnOpen, setBlockedOnOpen] = useState<boolean | null>(null);
  const limitMax = limitStatus?.max ?? null;

  useEffect(() => {
    if (userId) setDraft(readHabitDraft(userId));
  }, [userId]);

  useEffect(() => {
    if (userId && !limitLoading && blockedOnOpen === null) setBlockedOnOpen(isHabitLimitReached(limitStatus));
  }, [userId, limitLoading, limitStatus, blockedOnOpen]);

  const handleSubmit = useCallback(async (data: HabitWizardData): Promise<boolean | 'handled'> => {
    const result = await createHabit(data);
    if (result === 'upgrade') {
      // The quota filled up while the wizard was open: keep the work for after upgrading.
      if (userId) saveHabitDraft(userId, data);
      return 'handled';
    }
    if (result !== null && userId) clearHabitDraft(userId);
    return result !== null;
  }, [createHabit, userId]);

  const handleDiscardDraft = useCallback(() => {
    if (userId) clearHabitDraft(userId);
    setDraft(null);
    setWizardKey((key) => key + 1);
  }, [userId]);

  const leaveToHabits = useCallback(() => {
    router.replace(HABITS_PATH);
  }, [router]);

  if (isLoading) return <Loading />;

  if (!session) {
    router.replace('/login');
    return null;
  }

  if (blockedOnOpen === null || draft === undefined) return <Loading />;

  if (blockedOnOpen) {
    return (
      <div className="min-h-screen bg-canvas">
        <UpgradePrompt
          open
          onClose={leaveToHabits}
          title={getHabitLimitTitle(limitMax)}
          message={getHabitLimitMessage(limitMax)}
        />
      </div>
    );
  }

  return (
    <>
      <HabitWizard
        key={wizardKey}
        mode="create"
        initialData={draft ? habitDraftToInitialData(draft) : undefined}
        onSubmit={handleSubmit}
        additionalContent={draft ? <DraftNotice onDiscard={handleDiscardDraft} /> : undefined}
      />
      <UpgradePrompt
        open={upgradeMessage !== null}
        onClose={clearUpgradeMessage}
        title={getHabitLimitTitle(limitMax)}
        message={`${getHabitLimitMessage(limitMax)} ${DRAFT_SAVED_NOTE}`}
        secondaryAction={{ label: 'Guardar como borrador', onClick: leaveToHabits }}
      />
    </>
  );
}
