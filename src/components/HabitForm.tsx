'use client';

import { useState, useEffect } from 'react';
import { X, CircleAlert } from 'lucide-react';
import ChoiceChip from '@/components/habit-wizard/ChoiceChip';
import { DEFAULT_HABIT_COLOR } from '@/components/habit-wizard/constants';
import { WEEKDAY_INITIALS, WEEKDAY_ORDER } from '@/utils/date-helpers';

interface HabitFormData {
  name: string;
  description: string;
  targetDays: number[];
  color: string;
}

interface HabitFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: HabitFormData) => Promise<boolean>;
  onDelete?: () => Promise<boolean>;
  initialData?: {
    name: string;
    description: string | null;
    target_days: number[];
    color: string;
  };
  mode: 'create' | 'edit';
}

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];

export default function HabitForm({ isOpen, onClose, onSubmit, onDelete, initialData, mode }: HabitFormProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [targetDays, setTargetDays] = useState<number[]>(ALL_DAYS);
  const [color, setColor] = useState(DEFAULT_HABIT_COLOR);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (isOpen && initialData) {
      setName(initialData.name);
      setDescription(initialData.description ?? '');
      setTargetDays(
        Array.isArray(initialData.target_days) && initialData.target_days.length > 0
          ? [...initialData.target_days].sort((a, b) => a - b)
          : ALL_DAYS
      );
      setColor(initialData.color);
      setError(null);
      setShowConfirmDelete(false);
      setDeleting(false);
    } else if (isOpen) {
      setName('');
      setDescription('');
      setTargetDays(ALL_DAYS);
      setColor(DEFAULT_HABIT_COLOR);
      setError(null);
      setShowConfirmDelete(false);
      setDeleting(false);
    }
  }, [isOpen, initialData]);

  if (!isOpen) return null;

  const toggleDay = (day: number) => {
    setTargetDays(prev => {
      if (prev.includes(day)) {
        if (prev.length <= 1) return prev;
        return prev.filter(d => d !== day);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  };

  const setPreset = (days: number[]) => {
    setTargetDays([...days].sort((a, b) => a - b));
  };

  const arraysEqual = (a: number[], b: number[]): boolean => {
    if (a.length !== b.length) return false;
    const sortedA = [...a].sort((x, y) => x - y);
    const sortedB = [...b].sort((x, y) => x - y);
    return sortedA.every((v, i) => v === sortedB[i]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('El nombre es obligatorio');
      return;
    }

    if (trimmedName.length > 100) {
      setError('El nombre no puede superar 100 caracteres');
      return;
    }

    setSubmitting(true);
    const success = await onSubmit({
      name: trimmedName,
      description: description.trim() || '',
      targetDays,
      color,
    });
    setSubmitting(false);

    if (success) {
      onClose();
    } else {
      setError('Error al guardar el hábito');
    }
  };

  const handleDelete = async () => {
    if (!onDelete) return;
    if (!showConfirmDelete) {
      setShowConfirmDelete(true);
      return;
    }
    setDeleting(true);
    const success = await onDelete();
    setDeleting(false);
    if (!success) {
      setShowConfirmDelete(false);
      setError('Error al eliminar el hábito');
    }
  };

  return (
    <>
      <button type="button" aria-label="Cerrar" className="fixed inset-0 bg-black/50 z-40 cursor-default" onClick={onClose} />
      <div className="fixed inset-x-4 top-1/2 -translate-y-1/2 max-w-md mx-auto max-h-[85vh] rounded-xl shadow-sheet z-50 flex flex-col bg-canvas">
        <div className="flex items-center justify-between p-4 border-b flex-shrink-0 border-ink/10">
          <h3 className="text-heading font-semibold text-ink">
            {mode === 'create' ? 'Nuevo hábito' : 'Editar hábito'}
          </h3>
          <button
            onClick={onClose}
            className="p-2 rounded-lg transition-opacity active:opacity-60 text-ink"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" strokeWidth={1.5} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4 overflow-y-auto flex-1 min-h-0">
          {error && (
            <p role="alert" className="flex items-start gap-2 text-sm font-medium text-ink">
              <CircleAlert className="w-[18px] h-[18px] flex-shrink-0" strokeWidth={1.5} />
              {error}
            </p>
          )}

          <div>
            <label className="block text-sm font-medium mb-1 text-ink">
              Nombre *
            </label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              maxLength={100}
              placeholder="Ej: Leer 20 minutos"
              className="w-full px-3 py-2 rounded-lg border text-sm border-ink/20 text-ink placeholder:text-ink/60 bg-field"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1 text-ink">
              Descripción
            </label>
            <input
              type="text"
              value={description}
              onChange={e => setDescription(e.target.value)}
              maxLength={500}
              placeholder="Descripción opcional"
              className="w-full px-3 py-2 rounded-lg border text-sm border-ink/20 text-ink placeholder:text-ink/60 bg-field"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2 text-ink">
              Días
            </label>
            <div className="flex gap-1.5 mb-2">
              {WEEKDAY_ORDER.map((dayIndex) => (
                <ChoiceChip
                  key={dayIndex}
                  selected={targetDays.includes(dayIndex)}
                  onClick={() => toggleDay(dayIndex)}
                  className="flex-1 py-2"
                >
                  {WEEKDAY_INITIALS[dayIndex]}
                </ChoiceChip>
              ))}
            </div>
            <div className="flex gap-2">
              <ChoiceChip selected={arraysEqual(targetDays, ALL_DAYS)} onClick={() => setPreset(ALL_DAYS)}>
                Todos
              </ChoiceChip>
              <ChoiceChip selected={arraysEqual(targetDays, WEEKDAYS)} onClick={() => setPreset(WEEKDAYS)}>
                L-V
              </ChoiceChip>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !name.trim()}
            className="w-full py-2.5 rounded-lg text-sm font-semibold transition-opacity bg-ink text-canvas active:opacity-60 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {submitting ? 'Guardando...' : mode === 'create' ? 'Crear hábito' : 'Guardar cambios'}
          </button>

          {mode === 'edit' && onDelete && (
            <div className="pt-3 mt-3 border-t border-ink/10">
              {showConfirmDelete ? (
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
                    {deleting ? 'Eliminando...' : 'Confirmar'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="w-full py-2 rounded-lg border border-ink text-sm font-medium text-ink transition-opacity active:opacity-60"
                >
                  Eliminar hábito
                </button>
              )}
            </div>
          )}
        </form>
      </div>
    </>
  );
}
