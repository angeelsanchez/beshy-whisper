'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Trash2 } from 'lucide-react';
import type { HabitTemplate } from '@/lib/habit-templates';
import StepIndicator from './StepIndicator';
import TemplateStep from './TemplateStep';
import ConfigureStep from './ConfigureStep';
import ConfirmStep from './ConfirmStep';
import { getInitialForm } from './utils';
import type { FormState, HabitWizardProps, HabitWizardData } from './types';

export type { HabitWizardData, FrequencyMode, HabitWizardProps, FormState, InitialHabitData, FieldUpdater } from './types';

export default function HabitWizard({ mode, initialData, onSubmit, onDelete, additionalContent }: HabitWizardProps): React.ReactElement {
  const router = useRouter();

  // A create with initial data is a restored draft: skip the template step.
  const [step, setStep] = useState(mode === 'edit' || initialData ? 2 : 1);
  const [form, setForm] = useState<FormState>(() => getInitialForm(initialData));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const updateField = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm(prev => ({ ...prev, [key]: value }));
    setError(null);
  }, []);

  const handleSelectTemplate = useCallback((template: HabitTemplate) => {
    setForm({
      name: template.name,
      description: template.description ?? '',
      trackingType: template.trackingType,
      targetValueStr: template.targetValue?.toString() ?? '',
      unit: template.unit ?? '',
      frequencyMode: 'specific_days',
      targetDays: [...template.suggestedDays].sort((a, b) => a - b),
      weeklyTargetStr: '3',
      color: template.color,
      icon: template.icon,
      category: template.category,
      reminderEnabled: false,
      reminderTime: '09:00',
      hasProgression: false,
      ifThenCue: '',
      ifThenAction: '',
    });
    setStep(2);
    setError(null);
  }, []);

  const handleCustom = useCallback(() => {
    setForm(getInitialForm());
    setStep(2);
    setError(null);
  }, []);

  const toggleDay = useCallback((day: number) => {
    setForm(prev => {
      const { targetDays } = prev;
      if (targetDays.includes(day)) {
        if (targetDays.length <= 1) return prev;
        return { ...prev, targetDays: targetDays.filter(d => d !== day) };
      }
      return { ...prev, targetDays: [...targetDays, day].sort((a, b) => a - b) };
    });
  }, []);

  const setDayPreset = useCallback((days: number[]) => {
    setForm(prev => ({ ...prev, targetDays: [...days].sort((a, b) => a - b) }));
  }, []);

  const validateStep2 = useCallback((): boolean => {
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setError('El nombre es obligatorio');
      return false;
    }
    if (trimmedName.length > 100) {
      setError('El nombre no puede superar 100 caracteres');
      return false;
    }
    if (form.trackingType === 'quantity') {
      const val = Number(form.targetValueStr);
      if (!form.targetValueStr || isNaN(val) || val <= 0) {
        setError('Introduce un objetivo numérico válido');
        return false;
      }
      if (!form.unit.trim()) {
        setError('La unidad es obligatoria para hábitos de cantidad');
        return false;
      }
    }
    if (form.trackingType === 'timer') {
      const val = Number(form.targetValueStr);
      if (!form.targetValueStr || isNaN(val) || val <= 0) {
        setError('Introduce un objetivo en minutos válido');
        return false;
      }
    }
    if (!form.ifThenCue.trim() || !form.ifThenAction.trim()) {
      setError('Define cuándo y qué harás: te ayuda a que el hábito se quede de verdad');
      return false;
    }
    return true;
  }, [form.name, form.trackingType, form.targetValueStr, form.unit, form.ifThenCue, form.ifThenAction]);

  const handleNext = useCallback(() => {
    if (step !== 2) return;
    if (!validateStep2()) return;
    setStep(3);
    setError(null);
  }, [step, validateStep2]);

  const handleBack = useCallback(() => {
    setError(null);
    setShowConfirmDelete(false);
    if (step === 2 && mode === 'create') {
      setStep(1);
    } else if (step === 3) {
      setStep(2);
    } else {
      router.back();
    }
  }, [step, mode, router]);

  const buildSubmitData = useCallback((): HabitWizardData => {
    const data: HabitWizardData = {
      name: form.name.trim(),
      description: form.description.trim(),
      trackingType: form.trackingType,
      frequencyMode: form.frequencyMode,
      targetDays: form.targetDays,
      color: form.color,
    };
    if (form.frequencyMode === 'weekly_count') {
      data.weeklyTarget = Number(form.weeklyTargetStr) || 3;
    }
    if (form.trackingType === 'quantity') {
      data.targetValue = Number(form.targetValueStr);
      data.unit = form.unit.trim();
    }
    if (form.trackingType === 'timer') {
      data.targetValue = Number(form.targetValueStr);
      data.unit = 'min';
    }
    if (form.icon) data.icon = form.icon;
    if (form.category) data.category = form.category;
    if (form.reminderEnabled && form.reminderTime) {
      data.reminderTime = form.reminderTime;
    }
    if (form.hasProgression) {
      data.hasProgression = true;
    }
    if (form.ifThenCue.trim()) data.ifThenCue = form.ifThenCue.trim();
    if (form.ifThenAction.trim()) data.ifThenAction = form.ifThenAction.trim();
    return data;
  }, [form]);

  const handleSubmit = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    const success = await onSubmit(buildSubmitData());
    setSubmitting(false);

    if (success === true) {
      router.push('/habits');
    } else if (success === false) {
      setError('Error al guardar el hábito');
    }
  }, [submitting, onSubmit, buildSubmitData, router]);

  const handleDelete = useCallback(async () => {
    if (!onDelete) return;
    if (!showConfirmDelete) {
      setShowConfirmDelete(true);
      return;
    }
    setDeleting(true);
    const success = await onDelete();
    setDeleting(false);
    if (success) {
      router.push('/habits');
    } else {
      setShowConfirmDelete(false);
      setError('Error al eliminar el hábito');
    }
  }, [onDelete, showConfirmDelete, router]);

  const stepTitles: Record<number, string> = {
    1: 'Nuevo hábito',
    2: mode === 'edit' ? 'Editar hábito' : 'Configura tu hábito',
    3: 'Confirma',
  };

  return (
    <div className="min-h-screen pb-24 lg:pb-8 lg:pl-20 bg-canvas">
      <div className="max-w-lg mx-auto px-4 pt-6">
        <div className="flex items-center gap-3 mb-4">
          <button
            onClick={handleBack}
            className="p-2 -ml-2 rounded-lg transition-opacity active:opacity-60 text-ink"
            aria-label="Volver"
          >
            <ArrowLeft className="w-5 h-5" strokeWidth={1.5} />
          </button>
          <h1 className="text-title font-semibold flex-1 text-ink">
            {stepTitles[step]}
          </h1>
          {mode === 'edit' && onDelete && (
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="p-2 -mr-2 rounded-lg transition-opacity text-ink active:opacity-60 disabled:opacity-40 disabled:cursor-not-allowed"
              aria-label="Eliminar hábito"
            >
              <Trash2 className="w-5 h-5" strokeWidth={1.5} />
            </button>
          )}
        </div>

        {showConfirmDelete && (
          <div className="mb-4 p-3 rounded-lg border border-ink">
            <p className="text-meta text-center mb-2 text-ink">
              Se desactivará el hábito y sus registros
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowConfirmDelete(false)}
                disabled={deleting}
                className="flex-1 py-2 rounded-lg text-sm font-medium text-ink/70 transition-opacity active:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 py-2 rounded-lg border border-ink text-sm font-medium text-ink transition-opacity active:opacity-60 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {deleting ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        )}

        <StepIndicator step={step} />

        {step === 1 && (
          <TemplateStep
            onSelectTemplate={handleSelectTemplate}
            onCustom={handleCustom}
          />
        )}

        {step === 2 && (
          <ConfigureStep
            form={form}
            error={error}
            onChange={updateField}
            onDayToggle={toggleDay}
            onDayPreset={setDayPreset}
            onNext={handleNext}
          />
        )}

        {step === 3 && (
          <ConfirmStep
            form={form}
            mode={mode}
            error={error}
            submitting={submitting}
            onChange={updateField}
            onSubmit={handleSubmit}
          />
        )}

        {additionalContent}
      </div>
    </div>
  );
}
