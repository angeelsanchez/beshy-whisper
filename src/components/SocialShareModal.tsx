'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Check, CircleAlert, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { useTheme } from '@/context/ThemeContext';

interface Objective {
  id: string;
  text: string;
  done: boolean;
}

interface SocialShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  entry: {
    id: string;
    mensaje: string;
    fecha: string;
    franja: 'DIA' | 'NOCHE' | 'SEMANA';
    display_name: string;
    display_id: string;
    profile_photo_url?: string | null;
  };
}

type ImageMode = 'normal' | 'bubble' | 'sticker';

export default function SocialShareModal({
  isOpen,
  onClose,
  entry
}: Readonly<SocialShareModalProps>) {
  const { isDay } = useTheme();
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeMode, setActiveMode] = useState<ImageMode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [objectives, setObjectives] = useState<Objective[]>([]);
  const [copied, setCopied] = useState(false);
  const modalRef = useRef<HTMLDialogElement>(null);
  useFocusTrap(modalRef, { isActive: isOpen, onClose });

  useEffect(() => {
    if (!isOpen || !entry.id) return;

    const fetchObjectives = async (): Promise<void> => {
      const { data, error: fetchError } = await supabase
        .from('objectives')
        .select('*')
        .eq('entry_id', entry.id)
        .order('created_at', { ascending: true });

      if (!fetchError && data) {
        setObjectives(data);
      }
    };

    fetchObjectives();
  }, [isOpen, entry.id]);

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      setIsGenerating(false);
      setActiveMode(null);
      setCopied(false);
    }
  }, [isOpen]);

  const handleShare = useCallback(async (mode: ImageMode): Promise<void> => {
    setIsGenerating(true);
    setActiveMode(mode);
    setError(null);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 45000);

      const response = await fetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mensaje: entry.mensaje,
          objetivos: objectives,
          display_name: entry.display_name,
          display_id: entry.display_id,
          fecha: entry.fecha,
          mode,
          isDay,
          profile_photo_url: entry.profile_photo_url ?? null,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`Error ${response.status}`);
      }

      const blob = await response.blob();
      const file = new File([blob], `beshy-${mode}-${Date.now()}.png`, { type: 'image/png' });

      if ('share' in navigator && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: 'Mi whisper BESHY',
            text: `${entry.mensaje}\n\n#BESHY #Whisper`,
            files: [file]
          });
          onClose();
          return;
        } catch (error_) {
          if (error_ instanceof Error && error_.name === 'AbortError') {
            return;
          }
        }
      }

      const url = globalThis.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      globalThis.URL.revokeObjectURL(url);
    } catch {
      setError('No se pudo generar la imagen. Inténtalo de nuevo.');
    } finally {
      setIsGenerating(false);
      setActiveMode(null);
    }
  }, [entry, objectives, isDay, onClose]);

  const handleCopyText = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(entry.mensaje);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('No se pudo copiar el texto');
    }
  };

  const handleWhatsApp = (): void => {
    const text = `${entry.mensaje}\n\n#BESHY #Whisper`;
    const isMobile = /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
    const url = isMobile
      ? `whatsapp://send?text=${encodeURIComponent(text)}`
      : `https://web.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    globalThis.open(url, '_blank');
  };

  if (!isOpen) return null;

  const imageFormats: ReadonlyArray<{ mode: ImageMode; label: string }> = [
    { mode: 'bubble', label: 'Burbuja' },
    { mode: 'sticker', label: 'Sticker' },
    { mode: 'normal', label: 'Story' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <button
        type="button"
        aria-label="Cerrar modal"
        className="absolute inset-0 bg-ink/40 cursor-default"
        onClick={onClose}
      />
      <dialog
        ref={modalRef}
        open
        aria-modal="true"
        aria-labelledby="share-modal-title"
        className="relative m-0 p-0 border-none bg-field text-ink rounded-t-xl sm:rounded-xl w-full sm:max-w-[340px] sm:mx-4 shadow-sheet"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-ink/10">
          <h3 id="share-modal-title" className="text-sm font-semibold">Compartir</h3>
          <button
            onClick={onClose}
            className="p-1 rounded-full transition-opacity active:opacity-60"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" strokeWidth={1.5} />
          </button>
        </div>

        <div className="px-5 py-4">
          {error && (
            <p role="alert" className="flex items-center gap-1.5 mb-3 text-meta font-medium">
              <CircleAlert className="w-4 h-4 shrink-0" strokeWidth={1.5} />
              {error}
            </p>
          )}

          <p className="text-meta text-ink/60 mb-2">Compartir como imagen</p>
          <div className="mb-4 border-t border-ink/10">
            {imageFormats.map(({ mode, label }) => {
              const isLoading = isGenerating && activeMode === mode;
              return (
                <button
                  key={mode}
                  onClick={() => handleShare(mode)}
                  disabled={isGenerating}
                  className="flex w-full items-center justify-between py-3 border-b border-ink/10 text-sm font-medium transition-opacity active:opacity-60 disabled:opacity-40"
                >
                  <span>{isLoading ? 'Generando...' : label}</span>
                  {isLoading && (
                    <span className="animate-spin rounded-full h-4 w-4 border-2 border-t-transparent border-ink" />
                  )}
                </button>
              );
            })}
          </div>

          <p className="text-meta text-ink/60 mb-2">O solo texto</p>
          <div className="flex gap-5">
            <button
              onClick={handleCopyText}
              className="flex items-center gap-1.5 py-2 text-sm font-medium underline underline-offset-4 transition-opacity active:opacity-60"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" strokeWidth={1.5} />
                  Copiado
                </>
              ) : (
                'Copiar texto'
              )}
            </button>
            <button
              onClick={handleWhatsApp}
              className="py-2 text-sm font-medium underline underline-offset-4 transition-opacity active:opacity-60"
            >
              WhatsApp
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
