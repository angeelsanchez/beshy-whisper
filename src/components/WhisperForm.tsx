'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Check, ChevronDown, CircleAlert, Plus, X } from 'lucide-react';
import PeakEndMemory from '@/components/PeakEndMemory';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { fetchOwnEntries } from '@/lib/own-entries-client';
import { usePostContext, EntryWithUser } from '@/context/PostContext';
import MoodSelector from './MoodSelector';
import ChallengeToggle from './ChallengeToggle';
import WhisperHabitSelector from './WhisperHabitSelector';
import type { HabitSnapshotPayload } from './WhisperHabitSelector';
import ManifestationSection from './ManifestationSection';
import GuidedQuestionsEditor from './GuidedQuestionsEditor';
import ManifestationCelebrationModal from './ManifestationCelebrationModal';
import type { FulfilledManifestation } from '@/hooks/useManifestations';
import { useActiveChallenge } from '@/hooks/useActiveChallenge';
import { useWhisperDraft } from '@/hooks/useWhisperDraft';
import { useWhisperSlotStatus } from '@/hooks/useWhisperSlotStatus';
import WhisperSlotDone from '@/components/WhisperSlotDone';
import { getWeekBounds } from '@/utils/date-helpers';
import { createTemporaryEntryId } from '@/utils/entry-ids';
import { GUEST_DRAFT_OWNER } from '@/lib/whisper-draft';
import type { Mood } from '@/types/mood';
import { logger } from '@/lib/logger';
import { isDaytimeHour } from '@/lib/theme';
import { getPromptOfTheDay } from '@/data/writing-prompts';
import {
  MAX_WHISPER_LENGTH,
  NO_CUSTOM_GUIDED_QUESTIONS,
  composeGuidedEntry,
  fitsWhisperLength,
  parseCustomGuidedQuestions,
  readGuidedModePreference,
  resolveGuidedQuestions,
  saveGuidedModePreference,
  type CustomGuidedQuestion,
  type CustomGuidedQuestions,
  type GuidedAnswers,
  type GuidedFranja,
  type GuidedQuestion,
} from '@/lib/guided-entry';

const MAX_OBJECTIVES = 15;
const MAX_WEEKLY_OBJECTIVES = 3;
const TIME_OF_DAY_CHECK_MS = 60_000;
const CONFIRMATION_VISIBLE_MS = 3_000;
const OBJECTIVE_ERROR_VISIBLE_MS = 3_000;
const OBJECTIVES_REFRESH_DELAY_MS = 800;
const KEYBOARD_SCROLL_DELAY_MS = 300;
const MOBILE_MAX_WIDTH_PX = 768;
const KEYBOARD_VIEWPORT_RATIO = 0.75;
const TEXTAREA_MAX_HEIGHT_PX = 320;
const WEEKLY_PLACEHOLDER = 'Esta semana...';
const FALLBACK_IP = '0.0.0.0';

interface Objective {
  id: string;
  text: string;
}

interface DailyObjective {
  id: string;
  text: string;
  done: boolean;
}

type Franja = 'DIA' | 'NOCHE' | 'SEMANA';

const useTimeOfDay = () => {
  const [isDay, setIsDay] = useState(true);

  useEffect(() => {
    const checkTimeOfDay = () => setIsDay(isDaytimeHour(new Date().getHours()));

    checkTimeOfDay();
    const interval = setInterval(checkTimeOfDay, TIME_OF_DAY_CHECK_MS);

    return () => clearInterval(interval);
  }, []);

  return isDay;
};

interface PeriodTabProps {
  readonly label: string;
  readonly active: boolean;
  readonly onSelect: () => void;
}

function PeriodTab({ label, active, onSelect }: PeriodTabProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={`-mb-px min-h-[44px] border-b-2 text-base transition-colors active:opacity-60 ${
        active ? 'border-ink font-medium text-ink' : 'border-transparent text-ink/70 hover:text-ink'
      }`}
    >
      {label}
    </button>
  );
}

interface GuidedFieldsProps {
  readonly questions: readonly GuidedQuestion[];
  readonly answers: GuidedAnswers;
  readonly onAnswerChange: (questionId: string, lineIndex: number, value: string) => void;
  readonly readOnly: boolean;
}

function GuidedFields({ questions, answers, onAnswerChange, readOnly }: GuidedFieldsProps) {
  return (
    <div className="mb-2 space-y-6">
      {questions.map((question) => (
        <fieldset key={question.id}>
          <legend className="mb-1 text-meta text-ink/70">{question.prompt}</legend>
          {Array.from({ length: question.lines }, (_, lineIndex) => (
            <input
              key={lineIndex}
              type="text"
              value={answers[question.id]?.[lineIndex] ?? ''}
              onChange={(e) => onAnswerChange(question.id, lineIndex, e.target.value)}
              readOnly={readOnly}
              aria-label={question.lines > 1 ? `${question.prompt} ${lineIndex + 1}` : question.prompt}
              className="w-full border-0 border-b border-ink/10 bg-transparent px-0 py-3 font-reading text-reading text-ink focus:border-ink/30 focus:outline-none"
            />
          ))}
        </fieldset>
      ))}
    </div>
  );
}

interface ObjectiveChecklistProps {
  readonly title: string;
  readonly objectives: readonly DailyObjective[];
  readonly onToggle?: (id: string, done: boolean) => void;
}

function ObjectiveChecklist({ title, objectives, onToggle }: ObjectiveChecklistProps) {
  return (
    <div className="mb-4">
      <p className="mb-1 text-meta text-ink/70">{title}</p>
      {objectives.map((objective) => (
        <label
          key={objective.id}
          className="flex min-h-[44px] items-center gap-3 border-b border-ink/10 cursor-pointer"
        >
          <input
            type="checkbox"
            checked={objective.done}
            disabled={!onToggle}
            onChange={(e) => onToggle?.(objective.id, e.target.checked)}
            className="h-4 w-4 cursor-pointer accent-ink"
          />
          <span className={`flex-grow text-meta ${objective.done ? 'line-through text-ink/70' : 'text-ink'}`}>
            {objective.text}
          </span>
        </label>
      ))}
    </div>
  );
}

export default function WhisperForm() {
  const [message, setMessage] = useState('');
  const [guidedMode, setGuidedMode] = useState(false);
  const [guidedAnswers, setGuidedAnswers] = useState<GuidedAnswers>({});
  const [customQuestions, setCustomQuestions] = useState<CustomGuidedQuestions>(NO_CUSTOM_GUIDED_QUESTIONS);
  const [canEditQuestions, setCanEditQuestions] = useState(false);
  const [questionsEditorOpen, setQuestionsEditorOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [memoryShownAt, setMemoryShownAt] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const { data: session, status: sessionStatus } = useSession();
  const router = useRouter();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [viewportHeight, setViewportHeight] = useState(0);
  const { addLocalPost, refreshPosts } = usePostContext();

  const [selectedMood, setSelectedMood] = useState<Mood | null>(null);
  const [objectives, setObjectives] = useState<Objective[]>([]);
  const [dailyObjectives, setDailyObjectives] = useState<DailyObjective[]>([]);
  const [loadingDailyObjectives, setLoadingDailyObjectives] = useState(false);
  const [habitSnapshots, setHabitSnapshots] = useState<HabitSnapshotPayload[]>([]);
  const [selectedManifestationIds, setSelectedManifestationIds] = useState<string[]>([]);
  const [celebrationManifestation, setCelebrationManifestation] = useState<FulfilledManifestation | null>(null);
  const [participateInChallenge, setParticipateInChallenge] = useState(false);
  const [isWeekly, setIsWeekly] = useState(false);
  const [weeklyObjectives, setWeeklyObjectives] = useState<DailyObjective[]>([]);
  const [loadingWeeklyObjectives, setLoadingWeeklyObjectives] = useState(false);
  const { challenge: activeChallenge } = useActiveChallenge();

  const isDay = useTimeOfDay();
  const dayFranja: GuidedFranja = isDay ? 'DIA' : 'NOCHE';
  const guidedActive = guidedMode && !isWeekly;
  const currentSlot: Franja = isWeekly ? 'SEMANA' : dayFranja;
  const slotStatus = useWhisperSlotStatus({ enabled: Boolean(session?.user?.id), franja: dayFranja });
  const slotDone = slotStatus.done[currentSlot];
  const guidedQuestions = useMemo(
    () => resolveGuidedQuestions(dayFranja, customQuestions[dayFranja]),
    [dayFranja, customQuestions],
  );
  const entryText = guidedActive ? composeGuidedEntry(dayFranja, guidedAnswers, guidedQuestions) : message;
  const canSubmit = !isSubmitting && entryText.trim().length > 0 && fitsWhisperLength(entryText);
  const placeholder = useMemo(
    () => (isWeekly ? WEEKLY_PLACEHOLDER : getPromptOfTheDay(dayFranja).text),
    [isWeekly, dayFranja],
  );

  // Wait one commit: useTimeOfDay sets the real franja in an effect, and the draft is stored per franja.
  const [draftReady, setDraftReady] = useState(false);
  useEffect(() => {
    setDraftReady(true);
  }, []);
  const { recovered: draftRecovered, clear: clearDraft } = useWhisperDraft({
    owner: draftReady && sessionStatus !== 'loading' ? session?.user?.id ?? GUEST_DRAFT_OWNER : null,
    franja: isWeekly ? 'SEMANA' : dayFranja,
    content: { text: message, answers: guidedAnswers },
    onRestore: (draft) => {
      setMessage(draft.text);
      setGuidedAnswers(draft.answers);
    },
  });

  useEffect(() => {
    setGuidedMode(readGuidedModePreference());
  }, []);

  useEffect(() => {
    if (!guidedMode || !session?.user?.id) return;
    let cancelled = false;
    const loadCustomQuestions = async () => {
      try {
        const response = await fetch('/api/user/guided-questions');
        if (!response.ok || cancelled) return;
        const data = (await response.json()) as { questions?: unknown; canEdit?: unknown };
        if (cancelled) return;
        setCustomQuestions(parseCustomGuidedQuestions(data.questions));
        setCanEditQuestions(data.canEdit === true);
      } catch (loadError) {
        logger.error('Error loading guided questions', { error: String(loadError) });
      }
    };
    void loadCustomQuestions();
    return () => {
      cancelled = true;
    };
  }, [guidedMode, session?.user?.id]);

  useEffect(() => {
    if (!confirmation) return;
    const timer = setTimeout(() => setConfirmation(null), CONFIRMATION_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [confirmation]);

  useEffect(() => {
    if (!isDay && session?.user?.id) {
      const loadDailyObjectives = async () => {
        setLoadingDailyObjectives(true);
        try {
          const response = await fetch('/api/objectives/today?franja=DIA');
          if (!response.ok) {
            throw new Error('Failed to load daily objectives');
          }
          const data = await response.json();
          setDailyObjectives(data.objectives || []);
        } catch (error) {
          logger.error('Error loading daily objectives', { error: String(error) });
          setDailyObjectives([]);
        } finally {
          setLoadingDailyObjectives(false);
        }
      };

      loadDailyObjectives();
    } else {
      setDailyObjectives([]);
    }
  }, [isDay, session?.user?.id]);

  useEffect(() => {
    if (isWeekly && session?.user?.id) {
      const loadWeeklyObjectives = async () => {
        setLoadingWeeklyObjectives(true);
        try {
          const response = await fetch('/api/objectives/previous-week');
          if (!response.ok) {
            throw new Error('Failed to load weekly objectives');
          }
          const data = await response.json();
          setWeeklyObjectives(data.objectives || []);
        } catch (error) {
          logger.error('Error loading weekly objectives', { error: String(error) });
          setWeeklyObjectives([]);
        } finally {
          setLoadingWeeklyObjectives(false);
        }
      };

      loadWeeklyObjectives();
    } else {
      setWeeklyObjectives([]);
    }
  }, [isWeekly, session?.user?.id]);

  useEffect(() => {
    if (session?.user?.id) {
      const loadPrivacyPreference = async () => {
        try {
          const response = await fetch('/api/user/settings');
          if (response.ok) {
            const data = await response.json();
            setIsPrivate(data.defaultPostPrivacy === 'private');
          }
        } catch (error) {
          logger.error('Error loading privacy preference', { error: String(error) });
        }
      };

      loadPrivacyPreference();
    }
  }, [session?.user?.id]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const updateViewport = () => {
      const currentHeight = window.visualViewport?.height || window.innerHeight;
      setViewportHeight(currentHeight);
      setKeyboardVisible(currentHeight < window.screen.height * KEYBOARD_VIEWPORT_RATIO);
    };

    updateViewport();

    window.addEventListener('resize', updateViewport);
    window.visualViewport?.addEventListener('resize', updateViewport);

    return () => {
      window.removeEventListener('resize', updateViewport);
      window.visualViewport?.removeEventListener('resize', updateViewport);
    };
  }, []);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const handleFocus = () => {
      if (window.innerWidth <= MOBILE_MAX_WIDTH_PX) {
        setTimeout(() => {
          textarea.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        }, KEYBOARD_SCROLL_DELAY_MS);
      }
    };

    textarea.addEventListener('focus', handleFocus);
    return () => textarea.removeEventListener('focus', handleFocus);
  }, [guidedActive]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, TEXTAREA_MAX_HEIGHT_PX)}px`;
  }, [message, guidedActive]);

  useEffect(() => {
    if (session?.user?.id) {
      const wasGuest = sessionStorage.getItem('isGuest') === 'true';
      if (wasGuest) {
        sessionStorage.removeItem('isGuest');
        sessionStorage.removeItem('guestHasPosted');
        sessionStorage.removeItem('guestName');
      }
    }
  }, [session]);

  // Private whispers count too, and the anon key can't see them: ask the API.
  // If the check fails we let the server decide (/api/posts/create answers 409).
  const hasPostedInRange = async (franja: Franja, start: Date, end: Date): Promise<boolean> => {
    try {
      const { entries } = await fetchOwnEntries({ fields: 'dates', franja, from: start, to: end, limit: 1 });
      return entries.length > 0;
    } catch (err) {
      logger.warn('Error checking existing posts before publishing', { detail: err instanceof Error ? err.message : String(err) });
      return false;
    }
  };

  const canUserPost = async (franja: Franja): Promise<boolean> => {
    if (!session?.user.id && !sessionStorage.getItem('isGuest')) {
      router.push('/login');
      return false;
    }

    if (sessionStorage.getItem('isGuest') === 'true') {
      if (sessionStorage.getItem('guestHasPosted')) {
        setError('Los invitados solo pueden publicar un whisper.');
        return false;
      }
      return true;
    }

    const now = new Date();

    if (franja === 'SEMANA') {
      const { start, end } = getWeekBounds(now);
      if (await hasPostedInRange(franja, start, end)) {
        setError('Ya has publicado una reflexión semanal esta semana.');
        return false;
      }
      return true;
    }

    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    if (await hasPostedInRange(franja, startOfDay, endOfDay)) {
      setError(`Ya has publicado tu whisper de ${franja === 'DIA' ? 'la mañana' : 'la noche'} hoy.`);
      return false;
    }

    return true;
  };

  const publishAsUser = async ({ franja, ip }: { franja: Franja; ip: string }): Promise<void> => {
    if (!session?.user.id) return;

    const localEntry: EntryWithUser = {
      id: createTemporaryEntryId(),
      user_id: session.user.id,
      nombre: session.user.name || '',
      mensaje: entryText,
      fecha: new Date().toISOString(),
      ip,
      franja,
      guest: false,
      display_id: session.user.alias || 'BSY000',
      display_name: session.user.name || `Usuario ${session.user.alias || session.user.id}`,
      likes_count: 0,
      user_has_liked: false,
      reposts_count: 0,
      has_objectives: franja === 'DIA',
      is_private: isPrivate,
      mood: selectedMood,
    };

    addLocalPost(localEntry);

    const objectiveTexts = objectives
      .map(obj => obj.text.trim())
      .filter(t => t.length > 0);

    const res = await fetch('/api/posts/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mensaje: entryText,
        franja,
        is_private: isPrivate,
        objectives: objectiveTexts,
        mood: selectedMood,
        habitSnapshots: franja === 'NOCHE' ? habitSnapshots : [],
      }),
    });

    if (!res.ok) {
      const errData = await res.json();
      throw new Error(errData.error || 'Error al guardar el whisper');
    }

    if (participateInChallenge && activeChallenge) {
      const resData = await res.clone().json().catch(() => null);
      const realEntryId = resData?.entry?.id;
      if (realEntryId) {
        fetch('/api/challenges/participate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ challengeId: activeChallenge.id, entryId: realEntryId }),
        }).catch(() => {});
      }
    }

    if (franja === 'NOCHE' && selectedManifestationIds.length > 0) {
      const resData = await res.clone().json().catch(() => null);
      const realEntryId = resData?.entry?.id;
      fetch('/api/manifestations/reaffirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          manifestationIds: selectedManifestationIds,
          entryId: realEntryId ?? undefined,
        }),
      }).catch(() => {});
    }

    if (objectiveTexts.length > 0) {
      setTimeout(() => refreshPosts(), OBJECTIVES_REFRESH_DELAY_MS);
    }

    setMemoryShownAt(Date.now());
  };

  const publishAsGuest = async ({ franja, ip }: { franja: Franja; ip: string }): Promise<void> => {
    const guestName = sessionStorage.getItem('guestName') || 'Guest';
    const currentDate = new Date().toISOString();

    const localEntry: EntryWithUser = {
      id: createTemporaryEntryId(),
      user_id: null,
      nombre: guestName,
      mensaje: entryText,
      fecha: currentDate,
      ip,
      franja,
      guest: true,
      display_id: `${guestName} (Invitado)`,
      display_name: guestName,
      likes_count: 0,
      user_has_liked: false,
      reposts_count: 0,
      has_objectives: franja === 'DIA',
      is_private: false,
      mood: selectedMood,
    };

    addLocalPost(localEntry);

    const { data, error } = await supabase.from('entries').insert({
      user_id: null,
      nombre: guestName,
      mensaje: entryText,
      fecha: currentDate,
      ip,
      franja,
      guest: true,
      is_private: false,
      mood: selectedMood,
    }).select('id');

    if (error) {
      throw new Error(error.message);
    }

    if (data && data[0]) {
      sessionStorage.setItem('guestHasPosted', 'true');
    }
  };

  const resetForm = () => {
    setMessage('');
    setGuidedAnswers({});
    setObjectives([]);
    setHabitSnapshots([]);
    setSelectedManifestationIds([]);
    setSelectedMood(null);
    setParticipateInChallenge(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!entryText.trim()) {
      setError('Por favor escribe un mensaje.');
      return;
    }

    if (!fitsWhisperLength(entryText)) {
      setError(`El mensaje no puede exceder los ${MAX_WHISPER_LENGTH} caracteres.`);
      return;
    }

    if (isWeekly && objectives.length > MAX_WEEKLY_OBJECTIVES) {
      setError(`La reflexión semanal puede tener máximo ${MAX_WEEKLY_OBJECTIVES} objetivos.`);
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const franja: Franja = isWeekly ? 'SEMANA' : dayFranja;

      if (!(await canUserPost(franja))) {
        setIsSubmitting(false);
        return;
      }

      // Nunca se consulta la IP a terceros desde el navegador: la ruta de publicación la toma de la petición.
      const ip = FALLBACK_IP;

      if (session?.user.id) {
        await publishAsUser({ franja, ip });
        slotStatus.markDone(franja);
      } else {
        await publishAsGuest({ franja, ip });
      }

      setConfirmation(objectives.length > 0 ? 'Guardado. Los objetivos aparecerán en breve.' : 'Guardado.');
      resetForm();
      clearDraft();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al guardar el whisper');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setMessage(e.target.value);
  };

  const handleDiscardDraft = () => {
    clearDraft();
    setMessage('');
    setGuidedAnswers({});
  };

  const handleGuidedToggle = () => {
    const next = !guidedMode;
    setGuidedMode(next);
    saveGuidedModePreference(next);
  };

  const handleGuidedAnswerChange = (questionId: string, lineIndex: number, value: string) => {
    const question = guidedQuestions.find((q) => q.id === questionId);
    if (!question) return;
    setGuidedAnswers((prev) => {
      const lines = [...(prev[questionId] ?? Array<string>(question.lines).fill(''))];
      lines[lineIndex] = value;
      return { ...prev, [questionId]: lines };
    });
  };

  const handleQuestionsSaved = (questions: readonly CustomGuidedQuestion[]) => {
    setCustomQuestions((prev) => ({ ...prev, [dayFranja]: questions }));
    setQuestionsEditorOpen(false);
  };

  const handleAddObjective = () => {
    if (objectives.length >= MAX_OBJECTIVES) {
      setError(`Máximo ${MAX_OBJECTIVES} objetivos permitidos`);
      setTimeout(() => setError(''), OBJECTIVE_ERROR_VISIBLE_MS);
      return;
    }

    setObjectives([
      ...objectives,
      {
        id: `obj-${Date.now()}`,
        text: ''
      }
    ]);
  };

  const handleObjectiveTextChange = (id: string, text: string) => {
    setObjectives(
      objectives.map(obj =>
        obj.id === id ? { ...obj, text } : obj
      )
    );
  };

  const handleRemoveObjective = (id: string) => {
    setObjectives(objectives.filter(obj => obj.id !== id));
  };

  const handleHabitSelectionChange = useCallback((snapshots: HabitSnapshotPayload[]) => {
    setHabitSnapshots(snapshots);
  }, []);

  const handleToggleDailyObjective = async (objectiveId: string, newDoneStatus: boolean) => {
    try {
      const response = await fetch('/api/objectives', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          objectiveId,
          done: newDoneStatus
        })
      });

      if (!response.ok) {
        throw new Error('Failed to update objective');
      }

      setDailyObjectives(dailyObjectives.map(obj =>
        obj.id === objectiveId ? { ...obj, done: newDoneStatus } : obj
      ));
    } catch (error) {
      logger.error('Error toggling objective', { error: String(error) });
    }
  };

  return (
    <div
      className={`w-full max-w-[65ch] rounded-xl bg-field px-4 py-4 mobile-form-container ${
        keyboardVisible ? 'keyboard-active' : ''
      }`}
      style={{
        minHeight: keyboardVisible && viewportHeight > 0 ? `${viewportHeight}px` : undefined
      }}
    >
      {memoryShownAt !== null && (
        <PeakEndMemory key={memoryShownAt} onClose={() => setMemoryShownAt(null)} />
      )}

      <h2 className="mb-2 text-heading font-semibold">
        {isWeekly ? 'Reflexión semanal' : (dayFranja === 'DIA' ? 'Whisper de la mañana' : 'Whisper de la noche')}
      </h2>

      <div className="mb-4 flex items-end justify-between border-b border-ink/10">
        <div className="flex gap-6">
          <PeriodTab label="Diaria" active={!isWeekly} onSelect={() => setIsWeekly(false)} />
          <PeriodTab label="Semanal" active={isWeekly} onSelect={() => setIsWeekly(true)} />
        </div>
        {!isWeekly && !slotDone && (
          <button
            type="button"
            onClick={handleGuidedToggle}
            aria-pressed={guidedMode}
            className={`min-h-[44px] text-meta underline-offset-4 transition-colors active:opacity-60 ${
              guidedMode ? 'font-medium text-ink underline' : 'text-ink/70 hover:text-ink'
            }`}
          >
            Modo guiado
          </button>
        )}
      </div>

      {questionsEditorOpen && (
        <GuidedQuestionsEditor
          franja={dayFranja}
          questions={customQuestions[dayFranja]}
          canEdit={canEditQuestions}
          onClose={() => setQuestionsEditorOpen(false)}
          onSaved={handleQuestionsSaved}
        />
      )}

      {slotDone ? (
        <WhisperSlotDone
          slot={currentSlot}
          hour={new Date().getHours()}
          confirmation={confirmation}
          onOpenWeekly={!isWeekly && !slotStatus.done.SEMANA ? () => setIsWeekly(true) : undefined}
        />
      ) : (
        <>
          {draftRecovered && (
            <p className="mb-2 flex flex-wrap items-center gap-x-3 text-meta text-ink/70">
              Borrador recuperado
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="min-h-[44px] underline underline-offset-4 transition-opacity hover:text-ink active:opacity-60"
              >
                Descartar
              </button>
            </p>
          )}

          <form onSubmit={handleSubmit}>
            {guidedActive ? (
              <>
                <GuidedFields
                  questions={guidedQuestions}
                  answers={guidedAnswers}
                  onAnswerChange={handleGuidedAnswerChange}
                  readOnly={slotStatus.loading}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuestionsEditorOpen(true)}
                    className="min-h-[44px] text-meta text-ink/70 underline underline-offset-4 transition-colors hover:text-ink active:opacity-60"
                  >
                    Editar preguntas
                  </button>
                  {!canEditQuestions && <span className="text-meta text-ink/70">Pro</span>}
                </div>
              </>
            ) : (
              <>
                <label htmlFor="whisper-textarea" className="sr-only">Escribe tu whisper aquí</label>

                <textarea
                  id="whisper-textarea"
                  ref={textareaRef}
                  value={message}
                  onChange={handleTextChange}
                  placeholder={placeholder}
                  readOnly={slotStatus.loading}
                  aria-busy={slotStatus.loading}
                  autoFocus
                  className={`w-full min-h-[200px] resize-none border-0 border-b border-ink/10 bg-transparent px-0 py-4 font-reading text-reading text-ink placeholder:text-ink/60 focus:border-ink/30 focus:outline-none focus:ring-0 rounded-none transition-colors ${
                    keyboardVisible ? 'max-h-[160px]' : 'max-h-[320px]'
                  }`}
                  maxLength={MAX_WHISPER_LENGTH}
                />
              </>
            )}

            <p className="mb-4 mt-1 text-right text-meta tabular-nums text-ink/70">
              {`${entryText.length}/${MAX_WHISPER_LENGTH}`}
            </p>

            {objectives.length > 0 && (
              <div className="mb-4">
                <p className="mb-1 text-meta text-ink/70">Objetivos</p>
                {objectives.map(objective => (
                  <div key={objective.id} className="flex items-center gap-2 border-b border-ink/10">
                    <label htmlFor={`objective-${objective.id}`} className="sr-only">Objetivo</label>
                    <input
                      id={`objective-${objective.id}`}
                      type="text"
                      value={objective.text}
                      onChange={(e) => handleObjectiveTextChange(objective.id, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddObjective();
                        }
                      }}
                      placeholder="Escribe tu objetivo aquí"
                      className="flex-grow border-0 bg-transparent px-0 py-3 font-reading text-reading text-ink placeholder:text-ink/60 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveObjective(objective.id)}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center text-ink/70 transition-opacity hover:text-ink active:opacity-60"
                      aria-label="Eliminar objetivo"
                    >
                      <X className="h-[18px] w-[18px]" strokeWidth={1.5} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {isDay && (
              <button
                type="button"
                onClick={handleAddObjective}
                className="mb-4 flex min-h-[44px] items-center gap-2 text-meta text-ink/70 transition-opacity hover:text-ink active:opacity-60"
                aria-label="Añadir objetivo"
              >
                <Plus className="h-[18px] w-[18px]" strokeWidth={1.5} />
                Añadir objetivo
              </button>
            )}

            <button
              type="button"
              onClick={() => setOptionsOpen((open) => !open)}
              aria-expanded={optionsOpen}
              aria-controls="whisper-more-options"
              className="mb-2 flex min-h-[44px] items-center gap-1 text-meta text-ink/70 transition-opacity hover:text-ink active:opacity-60"
            >
              Más opciones
              <ChevronDown
                className={`h-[18px] w-[18px] transition-transform duration-200 ${optionsOpen ? 'rotate-180' : ''}`}
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </button>

            <div id="whisper-more-options" className={optionsOpen ? 'mb-4' : 'hidden'}>
              <MoodSelector selected={selectedMood} onChange={setSelectedMood} />

              {isWeekly && session?.user?.id && (
                loadingWeeklyObjectives ? (
                  <p className="mb-4 text-meta text-ink/70">Cargando objetivos de la semana anterior...</p>
                ) : weeklyObjectives.length > 0 ? (
                  <ObjectiveChecklist title="Objetivos de la semana anterior" objectives={weeklyObjectives} />
                ) : (
                  <p className="mb-4 text-meta text-ink/70">No tenías objetivos semanales la semana anterior</p>
                )
              )}

              {!isWeekly && !isDay && session?.user?.id && (
                loadingDailyObjectives ? (
                  <p className="mb-4 text-meta text-ink/70">Cargando objetivos de hoy...</p>
                ) : dailyObjectives.length > 0 ? (
                  <ObjectiveChecklist
                    title="Objetivos de hoy"
                    objectives={dailyObjectives}
                    onToggle={handleToggleDailyObjective}
                  />
                ) : (
                  <p className="mb-4 text-meta text-ink/70">No estableciste objetivos para hoy por la mañana</p>
                )
              )}

              {!isDay && session?.user?.id && (
                <WhisperHabitSelector
                  userId={session.user.id}
                  onSelectionChange={handleHabitSelectionChange}
                />
              )}

              {!isDay && session?.user?.id && (
                <ManifestationSection
                  isDay={isDay}
                  userId={session.user.id}
                  onSelectionChange={setSelectedManifestationIds}
                  onFulfilled={setCelebrationManifestation}
                />
              )}

              {activeChallenge && session?.user && (
                <ChallengeToggle
                  challenge={activeChallenge}
                  checked={participateInChallenge}
                  onChange={setParticipateInChallenge}
                />
              )}
            </div>

            {session?.user && (
              <div className="mb-4 flex min-h-[44px] items-center gap-3">
                <input
                  type="checkbox"
                  id="isPrivate"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="h-4 w-4 cursor-pointer accent-ink"
                />
                <label htmlFor="isPrivate" className="cursor-pointer text-meta text-ink/70">
                  Este whisper es solo para mí
                </label>
              </div>
            )}

            {error && (
              <p role="alert" className="mb-4 flex items-start gap-2 text-meta font-medium text-ink">
                <CircleAlert className="mt-0.5 h-[18px] w-[18px] flex-shrink-0" strokeWidth={1.5} aria-hidden="true" />
                {error}
              </p>
            )}

            {confirmation && (
              <p role="status" aria-live="polite" className="mb-4 flex items-center gap-2 text-meta font-medium text-ink">
                <Check className="h-[18px] w-[18px] flex-shrink-0" strokeWidth={1.5} aria-hidden="true" />
                {confirmation}
              </p>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="min-h-[48px] w-full rounded-lg bg-ink px-6 py-3 font-medium text-canvas transition-opacity active:opacity-60 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Guardar whisper"
            >
              {isSubmitting ? 'Guardando…' : 'Publicar'}
            </button>
          </form>
        </>
      )}

      <ManifestationCelebrationModal
        isOpen={celebrationManifestation !== null}
        onClose={() => setCelebrationManifestation(null)}
        manifestation={celebrationManifestation}
        onShare={(m) => {
          setCelebrationManifestation(null);
          window.dispatchEvent(new CustomEvent('share-manifestation', { detail: m }));
        }}
      />
    </div>
  );
}
