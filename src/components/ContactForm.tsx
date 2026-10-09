'use client';

import { useState } from 'react';
import { Check, CircleAlert, X } from 'lucide-react';
import { logger } from '@/lib/logger';

interface ContactFormProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

type SubmitStatus = 'idle' | 'success' | 'error';

const SIMULATED_SEND_MS = 1000;
const CLOSE_AFTER_SUCCESS_MS = 2000;
const INITIAL_FORM = { name: '', email: '', subject: 'Soporte BESHY', message: '' };

const FIELD_CLASS =
  'w-full rounded-lg border border-ink/10 bg-field px-4 py-3 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40';
const LABEL_CLASS = 'mb-2 block text-meta font-medium';

export default function ContactForm({ isOpen, onClose }: ContactFormProps) {
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<SubmitStatus>('idle');

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      await new Promise((resolve) => setTimeout(resolve, SIMULATED_SEND_MS));
      setSubmitStatus('success');

      setTimeout(() => {
        setFormData(INITIAL_FORM);
        setSubmitStatus('idle');
        onClose();
      }, CLOSE_AFTER_SUCCESS_MS);
    } catch (err) {
      logger.error('Contact form failed', { detail: err instanceof Error ? err.message : String(err) });
      setSubmitStatus('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/80 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="contact-title"
        className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-ink/10 bg-canvas text-ink shadow-sheet"
      >
        <div className="flex items-center justify-between border-b border-ink/10 p-5">
          <h2 id="contact-title" className="text-heading font-semibold">Contactar soporte</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60"
          >
            <X size={20} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label htmlFor="name" className={LABEL_CLASS}>Nombre *</label>
            <input
              type="text"
              id="name"
              name="name"
              required
              value={formData.name}
              onChange={handleInputChange}
              className={FIELD_CLASS}
              placeholder="Tu nombre completo"
            />
          </div>

          <div>
            <label htmlFor="email" className={LABEL_CLASS}>Email *</label>
            <input
              type="email"
              id="email"
              name="email"
              required
              value={formData.email}
              onChange={handleInputChange}
              className={FIELD_CLASS}
              placeholder="tu@email.com"
            />
          </div>

          <div>
            <label htmlFor="subject" className={LABEL_CLASS}>Asunto</label>
            <input
              type="text"
              id="subject"
              name="subject"
              value={formData.subject}
              onChange={handleInputChange}
              className={FIELD_CLASS}
              placeholder="Asunto de tu consulta"
            />
          </div>

          <div>
            <label htmlFor="message" className={LABEL_CLASS}>Mensaje *</label>
            <textarea
              id="message"
              name="message"
              required
              rows={4}
              value={formData.message}
              onChange={handleInputChange}
              className={`${FIELD_CLASS} resize-none`}
              placeholder="Describe tu consulta o problema..."
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-full bg-ink px-6 py-3 font-medium text-canvas transition-colors hover:bg-ink-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60 disabled:opacity-40"
          >
            {isSubmitting ? 'Enviando...' : 'Enviar mensaje'}
          </button>
        </form>

        {submitStatus === 'success' && (
          <p role="status" className="flex items-center gap-2 px-5 pb-5 font-medium">
            <Check size={18} strokeWidth={1.5} aria-hidden="true" />
            Mensaje enviado. Te responderemos en las próximas 24 horas.
          </p>
        )}

        {submitStatus === 'error' && (
          <p role="alert" className="flex items-center gap-2 px-5 pb-5 font-medium">
            <CircleAlert size={18} strokeWidth={1.5} aria-hidden="true" />
            Error al enviar. Inténtalo de nuevo o escribe a your@email.com
          </p>
        )}

        <div className="border-t border-ink/10 p-5 text-center text-meta text-ink/70">
          También puedes escribirnos directamente a{' '}
          <a href="mailto:your@email.com" className="text-ink underline underline-offset-4">
            your@email.com
          </a>
        </div>
      </div>
    </div>
  );
}
