'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, House, PenLine, Timer, type LucideIcon } from 'lucide-react';
import BodyPortal from '@/components/BodyPortal';
import ReminderSlotSelector from '@/components/ReminderSlotSelector';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import {
  ONBOARDING_PILLARS,
  ONBOARDING_PILLAR_CONFIG,
  ONBOARDING_STEP_COUNT,
  type OnboardingPillar,
} from '@/lib/onboarding';

export interface OnboardingResult {
  readonly choice: OnboardingPillar | null;
  /** `true` only when the person asked to go to the chosen pillar now. */
  readonly goToPillar: boolean;
}

interface OnboardingSheetProps {
  readonly onFinish: (result: OnboardingResult) => void;
}

type Step = 1 | 2 | 3;

const PREVIEW_ITEMS: readonly { readonly label: string; readonly Icon: LucideIcon }[] = [
  { label: 'Escribir', Icon: PenLine },
  { label: 'Foco', Icon: Timer },
  { label: 'Pueblo', Icon: House },
];

const TITLE_ID = 'onboarding-title';
const textButtonClass =
  'min-h-[44px] px-1 text-meta text-ink/70 underline underline-offset-4 transition-opacity hover:text-ink active:opacity-60';
const primaryButtonClass =
  'min-h-[48px] w-full rounded-full bg-ink px-6 py-3 font-medium text-canvas transition-opacity hover:bg-ink-hover active:opacity-60';

function WhatIsStep({ onNext }: { readonly onNext: () => void }): React.ReactElement {
  return (
    <>
      <h2 id={TITLE_ID} tabIndex={-1} className="focus:outline-none mb-3 text-title font-semibold">Qué es BESHY</h2>
      <p className="mb-8 text-base text-ink/70">
        Un diario tranquilo, sin dopamina: escribe dos veces al día, céntrate en lo que importa y mira crecer tu pueblo.
      </p>
      <ul className="mb-10 grid grid-cols-3 gap-2" aria-label="Lo que puedes hacer">
        {PREVIEW_ITEMS.map(({ label, Icon }) => (
          <li key={label} className="flex flex-col items-center gap-2 text-meta text-ink/70">
            <Icon className="h-8 w-8 text-ink" strokeWidth={1.5} aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>
      <button type="button" onClick={onNext} className={primaryButtonClass}>
        Siguiente
      </button>
    </>
  );
}

interface PillarStepProps {
  readonly selected: OnboardingPillar | null;
  readonly onPick: (pillar: OnboardingPillar) => void;
  readonly onBack: () => void;
}

function PillarStep({ selected, onPick, onBack }: PillarStepProps): React.ReactElement {
  return (
    <>
      <h2 id={TITLE_ID} tabIndex={-1} className="focus:outline-none mb-2 text-title font-semibold">¿Por dónde quieres empezar?</h2>
      <p className="mb-6 text-meta text-ink/70">Elige una cosa. El resto estará ahí cuando lo necesites.</p>
      <ul className="mb-6 border-t border-ink/10">
        {ONBOARDING_PILLARS.map((pillar) => (
          <li key={pillar} className="border-b border-ink/10">
            <button
              type="button"
              onClick={() => onPick(pillar)}
              aria-pressed={selected === pillar}
              className={`flex min-h-[56px] w-full items-center justify-between gap-3 text-left text-base transition-opacity active:opacity-60 ${
                selected === pillar ? 'font-medium text-ink' : 'text-ink'
              }`}
            >
              {ONBOARDING_PILLAR_CONFIG[pillar].label}
              <ChevronRight className="h-[18px] w-[18px] shrink-0 text-ink/60" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onBack} className={textButtonClass}>
        Atrás
      </button>
    </>
  );
}

interface CalmStepProps {
  readonly choice: OnboardingPillar;
  readonly onStart: () => void;
  readonly onOpenSettings: () => void;
  readonly onBack: () => void;
}

function CalmStep({ choice, onStart, onOpenSettings, onBack }: CalmStepProps): React.ReactElement {
  return (
    <>
      <h2 id={TITLE_ID} tabIndex={-1} className="focus:outline-none mb-3 text-title font-semibold">Tranquilidad</h2>
      <p className="mb-2 text-base text-ink/70">
        Las notificaciones son opcionales: solo llegan si las activas tú, y como mucho un recordatorio al día.
      </p>
      <ReminderSlotSelector />
      <Link href="/profile" onClick={onOpenSettings} className={`mb-6 inline-flex items-center ${textButtonClass}`}>
        Ajustar notificaciones en tu perfil
      </Link>
      <p className="mb-8 border-t border-ink/10 pt-4 text-meta text-ink/70">
        Tus whispers privados solo los ves tú; puedes descargar o borrar todo cuando quieras.
      </p>
      <button type="button" onClick={onStart} className={primaryButtonClass}>
        {ONBOARDING_PILLAR_CONFIG[choice].label}
      </button>
      <button type="button" onClick={onBack} className={`mt-2 ${textButtonClass}`}>
        Atrás
      </button>
    </>
  );
}

export default function OnboardingSheet({ onFinish }: OnboardingSheetProps): React.ReactElement {
  const [step, setStep] = useState<Step>(1);
  const [choice, setChoice] = useState<OnboardingPillar | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const isFirstStepRef = useRef(true);
  const skip = (): void => onFinish({ choice, goToPillar: false });
  useFocusTrap(sheetRef, { isActive: true, onClose: skip });

  // The button that moved the step unmounts with it: give screen readers the new title instead of <body>.
  useEffect(() => {
    if (isFirstStepRef.current) {
      isFirstStepRef.current = false;
      return;
    }
    sheetRef.current?.querySelector<HTMLElement>(`#${TITLE_ID}`)?.focus();
  }, [step]);

  const pickPillar = (pillar: OnboardingPillar): void => {
    setChoice(pillar);
    setStep(3);
  };

  return (
    <BodyPortal>
      <div className="fixed inset-0 z-[70] flex items-stretch justify-center sm:items-center sm:p-4">
        <div className="fixed inset-0 hidden bg-ink/40 sm:block" aria-hidden="true" />
        <div
          ref={sheetRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={TITLE_ID}
          className="relative flex w-full flex-col overflow-y-auto bg-field text-ink animate-fade-in sm:max-h-[90dvh] sm:max-w-md sm:rounded-xl sm:shadow-sheet"
          style={{
            paddingTop: 'max(env(safe-area-inset-top), 16px)',
            paddingBottom: 'max(env(safe-area-inset-bottom), 24px)',
          }}
        >
          <div className="flex items-center justify-between px-6">
            <p className="text-meta tabular-nums text-ink/60">
              Paso {step} de {ONBOARDING_STEP_COUNT}
            </p>
            <button type="button" onClick={skip} className={textButtonClass}>
              Saltar
            </button>
          </div>
          <div key={step} className="flex flex-1 flex-col justify-center px-6 pt-6 animate-rise-in">
            {step === 1 && <WhatIsStep onNext={() => setStep(2)} />}
            {step === 2 && <PillarStep selected={choice} onPick={pickPillar} onBack={() => setStep(1)} />}
            {step === 3 && choice && (
              <CalmStep
                choice={choice}
                onStart={() => onFinish({ choice, goToPillar: true })}
                onOpenSettings={skip}
                onBack={() => setStep(2)}
              />
            )}
          </div>
        </div>
      </div>
    </BodyPortal>
  );
}
