'use client';

import { useId, useState } from 'react';
import { useSession } from 'next-auth/react';
import { GoogleReCaptchaProvider, useGoogleReCaptcha } from 'react-google-recaptcha-v3';
import { Check, CircleAlert } from 'lucide-react';
import { logger } from '@/lib/logger';
import { MAX_SUPPORT_MESSAGE_LENGTH, SUPPORT_CATEGORIES, type SupportCategory } from '@/lib/schemas/support';
import {
  SUPPORT_CATEGORY_LABELS,
  SUPPORT_RECAPTCHA_ACTION,
  SUPPORT_RESPONSE_NOTE,
  getSupportEmail,
} from '@/lib/support-contact';

interface SupportFormProps {
  readonly initialCategory?: SupportCategory;
  readonly onSent?: () => void;
}

type SubmitState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'sending' }
  | { readonly kind: 'sent' }
  | { readonly kind: 'error'; readonly message: string };

/** El servidor decide: en producción este token no pasa la verificación; en STG con bypass, sí. */
const RECAPTCHA_UNAVAILABLE_TOKEN = 'unavailable';
const GENERIC_ERROR = 'No se pudo enviar el mensaje. Inténtalo de nuevo.';

const FIELD_CLASS =
  'w-full rounded-lg border border-ink/10 bg-field px-4 py-3 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40';
const LABEL_CLASS = 'mb-2 block text-meta font-medium';

async function readError(res: Response): Promise<string> {
  try {
    const body: unknown = await res.json();
    if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string') {
      return body.error;
    }
  } catch {
    // Respuesta sin JSON: se usa el mensaje genérico.
  }
  return GENERIC_ERROR;
}

function SupportEmailFallback(): React.JSX.Element | null {
  const email = getSupportEmail();
  if (!email) return null;
  return (
    <>
      {' '}También puedes escribir a{' '}
      <a href={`mailto:${email}`} className="text-ink underline underline-offset-4">
        {email}
      </a>
      .
    </>
  );
}

function SentNotice({ onReset }: { readonly onReset: () => void }): React.JSX.Element {
  return (
    <div role="status" className="space-y-3">
      <p className="flex items-center gap-2 font-medium">
        <Check size={18} strokeWidth={1.5} aria-hidden="true" />
        Mensaje enviado.
      </p>
      <p className="text-meta text-ink/70">{SUPPORT_RESPONSE_NOTE}</p>
      <button
        type="button"
        onClick={onReset}
        className="text-meta text-ink underline underline-offset-4 transition-opacity active:opacity-60"
      >
        Escribir otro mensaje
      </button>
    </div>
  );
}

function SupportFormFields({ initialCategory = 'other', onSent }: SupportFormProps): React.JSX.Element {
  const id = useId();
  const { status } = useSession();
  const { executeRecaptcha } = useGoogleReCaptcha();
  const [category, setCategory] = useState<SupportCategory>(initialCategory);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [state, setState] = useState<SubmitState>({ kind: 'idle' });
  const signedIn = status === 'authenticated';

  const getToken = async (): Promise<string> => {
    if (!executeRecaptcha) return RECAPTCHA_UNAVAILABLE_TOKEN;
    try {
      return await executeRecaptcha(SUPPORT_RECAPTCHA_ACTION);
    } catch (err) {
      logger.warn('reCAPTCHA unavailable for support form', { detail: err instanceof Error ? err.message : String(err) });
      return RECAPTCHA_UNAVAILABLE_TOKEN;
    }
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setState({ kind: 'sending' });
    try {
      const token = await getToken();
      const res = await fetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          message,
          token,
          ...(signedIn ? {} : { email: email.trim() }),
        }),
      });
      if (!res.ok) {
        setState({ kind: 'error', message: await readError(res) });
        return;
      }
      setMessage('');
      setState({ kind: 'sent' });
      onSent?.();
    } catch (err) {
      logger.error('Support form failed', { detail: err instanceof Error ? err.message : String(err) });
      setState({ kind: 'error', message: GENERIC_ERROR });
    }
  };

  if (state.kind === 'sent') {
    return <SentNotice onReset={() => setState({ kind: 'idle' })} />;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor={`${id}-category`} className={LABEL_CLASS}>Tema</label>
        <select
          id={`${id}-category`}
          value={category}
          onChange={(e) => setCategory(e.target.value as SupportCategory)}
          className={FIELD_CLASS}
        >
          {SUPPORT_CATEGORIES.map((value) => (
            <option key={value} value={value}>{SUPPORT_CATEGORY_LABELS[value]}</option>
          ))}
        </select>
      </div>

      {signedIn ? (
        <p className="text-meta text-ink/70">Te responderemos al email de tu cuenta.</p>
      ) : (
        <div>
          <label htmlFor={`${id}-email`} className={LABEL_CLASS}>Tu email</label>
          <input
            type="email"
            id={`${id}-email`}
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={FIELD_CLASS}
            placeholder="Para poder responderte"
          />
        </div>
      )}

      <div>
        <label htmlFor={`${id}-message`} className={LABEL_CLASS}>Mensaje</label>
        <textarea
          id={`${id}-message`}
          required
          rows={5}
          maxLength={MAX_SUPPORT_MESSAGE_LENGTH}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className={`${FIELD_CLASS} resize-none`}
          placeholder="Cuéntanos qué necesitas"
        />
      </div>

      {state.kind === 'error' && (
        <p role="alert" className="flex items-start gap-2 text-meta font-medium">
          <CircleAlert size={18} strokeWidth={1.5} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>{state.message}</span>
        </p>
      )}

      <button
        type="submit"
        disabled={state.kind === 'sending'}
        className="w-full rounded-full bg-ink px-6 py-3 font-medium text-canvas transition-colors hover:bg-ink-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60 disabled:opacity-40"
      >
        {state.kind === 'sending' ? 'Enviando…' : 'Enviar mensaje'}
      </button>

      <p className="text-meta text-ink/70">
        {SUPPORT_RESPONSE_NOTE}
        <SupportEmailFallback />
      </p>
    </form>
  );
}

export default function SupportForm(props: SupportFormProps): React.JSX.Element {
  return (
    <GoogleReCaptchaProvider
      reCaptchaKey={process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || ''}
      scriptProps={{ async: true, defer: true, appendTo: 'head' }}
    >
      <SupportFormFields {...props} />
    </GoogleReCaptchaProvider>
  );
}
