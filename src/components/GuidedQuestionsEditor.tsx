'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { Plus, X } from 'lucide-react';
import { useIsTwa } from '@/hooks/useIsTwa';
import { logger } from '@/lib/logger';
import { TWA_UPGRADE_MESSAGE, getPricingHref } from '@/lib/upgrade';
import {
  GUIDED_QUESTIONS,
  MAX_CUSTOM_GUIDED_QUESTIONS,
  MAX_GUIDED_LINES,
  MAX_GUIDED_PROMPT_LENGTH,
  MIN_GUIDED_LINES,
  parseCustomGuidedQuestions,
  type CustomGuidedQuestion,
  type GuidedFranja,
} from '@/lib/guided-entry';

const FRANJA_TITLES: Readonly<Record<GuidedFranja, string>> = {
  DIA: 'Preguntas de la mañana',
  NOCHE: 'Preguntas de la noche',
};
const LINE_OPTIONS = Array.from(
  { length: MAX_GUIDED_LINES - MIN_GUIDED_LINES + 1 },
  (_, index) => MIN_GUIDED_LINES + index,
);
const SAVE_ERROR = 'No se pudieron guardar las preguntas. Inténtalo de nuevo.';
const CONNECTION_ERROR = 'Error de conexión. Comprueba tu red e inténtalo de nuevo.';
const BUTTON_CLASS = 'min-h-[44px] text-meta text-ink/70 underline-offset-4 transition-colors hover:text-ink active:opacity-60 disabled:opacity-40';

interface DraftQuestion extends CustomGuidedQuestion {
  readonly key: number;
}

interface SheetProps {
  readonly titleId: string;
  readonly onClose: () => void;
  readonly children: React.ReactNode;
}

function Sheet({ titleId, onClose, children }: SheetProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <div className="fixed inset-0" aria-hidden="true" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
        className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl bg-field p-5 text-ink shadow-sheet"
      >
        {children}
      </div>
    </div>
  );
}

export function GuidedQuestionsProNotice({ onClose }: { readonly onClose: () => void }) {
  const pricingHref = getPricingHref(useIsTwa());

  return (
    <Sheet titleId="guided-pro-title" onClose={onClose}>
      <h2 id="guided-pro-title" className="mb-2 text-heading font-semibold">
        Preguntas propias
      </h2>
      <p className="mb-5 text-sm text-ink/70">
        {pricingHref === null
          ? TWA_UPGRADE_MESSAGE
          : `Con el plan Pro escribes tus propias preguntas para el modo guiado, hasta ${MAX_CUSTOM_GUIDED_QUESTIONS} por franja, en lugar de las predeterminadas.`}
      </p>
      <div className="flex items-center justify-between">
        <button type="button" onClick={onClose} className={BUTTON_CLASS}>
          Cerrar
        </button>
        {pricingHref && (
          <Link href={pricingHref} className="inline-flex min-h-[44px] items-center text-meta font-medium text-ink underline underline-offset-4">
            Ver planes
          </Link>
        )}
      </div>
    </Sheet>
  );
}

interface GuidedQuestionsEditorProps {
  readonly franja: GuidedFranja;
  readonly questions: readonly CustomGuidedQuestion[];
  readonly canEdit: boolean;
  readonly onClose: () => void;
  readonly onSaved: (questions: readonly CustomGuidedQuestion[]) => void;
}

export default function GuidedQuestionsEditor({
  franja,
  questions,
  canEdit,
  onClose,
  onSaved,
}: GuidedQuestionsEditorProps) {
  const nextKey = useRef(0);
  const createDraft = (question: CustomGuidedQuestion): DraftQuestion => ({ ...question, key: nextKey.current++ });
  const [drafts, setDrafts] = useState<readonly DraftQuestion[]>(() =>
    (questions.length > 0 ? questions : GUIDED_QUESTIONS[franja]).map(({ prompt, lines }) =>
      createDraft({ prompt, lines }),
    ),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!canEdit) return <GuidedQuestionsProNotice onClose={onClose} />;

  const updateDraft = (key: number, patch: Partial<CustomGuidedQuestion>) =>
    setDrafts((prev) => prev.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)));

  const addDraft = () => setDrafts((prev) => [...prev, createDraft({ prompt: '', lines: MIN_GUIDED_LINES })]);

  const removeDraft = (key: number) => setDrafts((prev) => prev.filter((draft) => draft.key !== key));

  const hasEmptyPrompt = drafts.some((draft) => draft.prompt.trim().length === 0);

  const save = async (payload: readonly CustomGuidedQuestion[]) => {
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/user/guided-questions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ franja, questions: payload }),
      });
      if (!response.ok) {
        setError(SAVE_ERROR);
        return;
      }
      const saved = parseCustomGuidedQuestions({ [franja]: ((await response.json()) as { questions?: unknown }).questions });
      onSaved(saved[franja]);
    } catch (saveError) {
      logger.error('Error saving guided questions', { error: String(saveError) });
      setError(CONNECTION_ERROR);
    } finally {
      setSaving(false);
    }
  };

  const handleSave = () =>
    save(drafts.map(({ prompt, lines }) => ({ prompt: prompt.trim(), lines })));

  return (
    <Sheet titleId="guided-editor-title" onClose={onClose}>
      <h2 id="guided-editor-title" className="mb-1 text-heading font-semibold">
        {FRANJA_TITLES[franja]}
      </h2>
      <p className="mb-4 text-meta text-ink/70">Hasta {MAX_CUSTOM_GUIDED_QUESTIONS}. Cada una admite de 1 a {MAX_GUIDED_LINES} respuestas.</p>

      <ul className="mb-2 space-y-4">
        {drafts.map((draft, index) => (
          <li key={draft.key} className="flex items-end gap-2">
            <div className="min-w-0 flex-grow">
              <input
                type="text"
                value={draft.prompt}
                maxLength={MAX_GUIDED_PROMPT_LENGTH}
                onChange={(e) => updateDraft(draft.key, { prompt: e.target.value })}
                aria-label={`Pregunta ${index + 1}`}
                className="w-full border-0 border-b border-ink/10 bg-transparent px-0 py-3 font-reading text-reading text-ink focus:border-ink/30 focus:outline-none"
              />
            </div>
            <select
              value={draft.lines}
              onChange={(e) => updateDraft(draft.key, { lines: Number(e.target.value) })}
              aria-label={`Respuestas de la pregunta ${index + 1}`}
              className="min-h-[44px] border-0 border-b border-ink/10 bg-transparent text-meta text-ink focus:border-ink/30 focus:outline-none"
            >
              {LINE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => removeDraft(draft.key)}
              aria-label={`Quitar pregunta ${index + 1}`}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center text-ink/70 hover:text-ink active:opacity-60"
            >
              <X size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>

      {drafts.length < MAX_CUSTOM_GUIDED_QUESTIONS && (
        <button type="button" onClick={addDraft} className={`${BUTTON_CLASS} inline-flex items-center gap-1`}>
          <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
          Añadir pregunta
        </button>
      )}

      {error && (
        <p role="alert" className="mt-3 text-meta text-ink">
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ink/10 pt-2">
        <button type="button" onClick={() => save([])} disabled={saving} className={BUTTON_CLASS}>
          Usar las predeterminadas
        </button>
        <div className="flex items-center gap-4">
          <button type="button" onClick={onClose} disabled={saving} className={BUTTON_CLASS}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || drafts.length === 0 || hasEmptyPrompt}
            className="min-h-[44px] text-meta font-medium text-ink underline underline-offset-4 transition-colors active:opacity-60 disabled:opacity-40"
          >
            Guardar
          </button>
        </div>
      </div>
    </Sheet>
  );
}
