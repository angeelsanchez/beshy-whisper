'use client';

import { useState, useRef } from 'react';
import { CircleAlert } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';

interface DownloadPDFModalProps {
  isOpen: boolean;
  onClose: () => void;
  entries: ReadonlyArray<{
    id: string;
    mensaje: string;
    fecha: string;
    franja: 'DIA' | 'NOCHE';
    objectives?: ReadonlyArray<{
      id: string;
      text: string;
      done: boolean;
    }>;
    is_private?: boolean;
    mood?: string | null;
  }>;
  userName: string;
  userId: string;
  bsyId: string;
  profilePhotoUrl?: string | null;
  isDay: boolean;
}

export default function DownloadPDFModal({
  isOpen,
  onClose,
  entries,
  userName,
  userId,
  bsyId,
  profilePhotoUrl,
  isDay,
}: Readonly<DownloadPDFModalProps>) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progressMessage, setProgressMessage] = useState('Generando tu PDF...');
  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(modalRef, { isActive: isOpen, onClose });

  if (!isOpen) return null;

  const generatePDF = async (): Promise<void> => {
    setError(null);
    setIsGenerating(true);
    setProgressMessage('Generando tu PDF...');

    const slowTimer = setTimeout(() => {
      setProgressMessage('Esto puede tardar unos segundos más...');
    }, 3000);

    try {
      const response = await fetch('/api/generate-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entries,
          userName,
          userId,
          isDay,
          bsyId,
          profilePhotoUrl: profilePhotoUrl ?? null,
        }),
      });

      if (!response.ok) {
        if (response.status === 408) {
          setError('La generación tardó demasiado. Intenta de nuevo.');
          return;
        }
        if (response.status === 429) {
          setError('Demasiadas solicitudes. Espera un momento antes de intentar de nuevo.');
          return;
        }
        const data = await response.json().catch(() => null);
        setError(data?.error || 'Error al generar el PDF. Intenta de nuevo.');
        return;
      }

      const blob = await response.blob();
      const formattedDate = new Date().toISOString().split('T')[0];
      const fileName = `beshy-whispers-${userId}-${formattedDate}.pdf`;

      const downloadViaLink = (pdfBlob: Blob): void => {
        const blobUrl = URL.createObjectURL(pdfBlob);
        const downloadLink = document.createElement('a');
        downloadLink.href = blobUrl;
        downloadLink.download = fileName;
        document.body.appendChild(downloadLink);
        downloadLink.click();
        setTimeout(() => {
          downloadLink.remove();
          URL.revokeObjectURL(blobUrl);
        }, 100);
      };

      const file = new File([blob], fileName, { type: 'application/pdf' });
      const canNativeShare = typeof navigator.share === 'function'
        && typeof navigator.canShare === 'function'
        && navigator.canShare({ files: [file] });

      if (canNativeShare) {
        try {
          await navigator.share({ files: [file], title: 'Mis Whispers' });
        } catch {
          downloadViaLink(blob);
        }
      } else {
        downloadViaLink(blob);
      }

      setTimeout(() => {
        onClose();
        setIsGenerating(false);
      }, 500);
    } catch {
      setError('Error de conexión. Comprueba tu red e intenta de nuevo.');
    } finally {
      clearTimeout(slowTimer);
      setIsGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/40">
      <div className="fixed inset-0" aria-hidden="true" onClick={onClose} />
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-modal-title"
        className="relative w-full max-w-md p-6 rounded-xl shadow-sheet bg-field text-ink"
      >
        <h2 id="pdf-modal-title" className="text-heading font-semibold mb-4">Descargar mis pensamientos</h2>

        {error && (
          <p role="alert" className="flex items-center gap-1.5 mb-4 font-medium">
            <CircleAlert className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            {error}
          </p>
        )}

        {isGenerating ? (
          <div className="text-center py-6">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-current mb-4"></div>
            <p className="mb-2">{progressMessage}</p>
            <p className="text-sm text-ink/70">Se generará un PDF con {entries.length} whispers.</p>
          </div>
        ) : (
          <>
            <p className="mb-6">
              Estás a punto de guardar una copia de todo lo que has escrito aquí. Nadie más verá este archivo: es solo para ti.
            </p>

            <p className="text-sm text-ink/70 mb-6">
              Guárdalo en un lugar seguro.
            </p>
          </>
        )}

        <div className="flex justify-end items-center gap-5 pt-4 border-t border-ink/10">
          <button
            onClick={onClose}
            disabled={isGenerating}
            className="py-2 text-sm font-medium underline underline-offset-4 transition-opacity cursor-pointer text-ink active:opacity-60 disabled:opacity-60 disabled:cursor-not-allowed"
            aria-label="Cancelar descarga"
          >
            Cancelar
          </button>

          <button
            onClick={generatePDF}
            disabled={isGenerating}
            className="px-4 py-2 rounded-lg transition-colors duration-200 cursor-pointer bg-ink text-canvas hover:bg-ink-hover disabled:opacity-60 disabled:cursor-not-allowed active:opacity-60"
            style={{ cursor: isGenerating ? 'wait' : 'pointer' }}
            aria-label="Descargar PDF con mis pensamientos"
          >
            {isGenerating ? 'Generando...' : 'Descargar PDF'}
          </button>
        </div>
      </div>
    </div>
  );
}
