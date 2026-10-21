import { WITHDRAWAL_DAYS } from '@/lib/pricing';
import type { SupportCategory } from '@/lib/schemas/support';

/** Texto común del formulario y de /ayuda: no hay dirección de soporte inventada. */
export const SUPPORT_RESPONSE_NOTE = 'Te responderemos por email en 48 h laborables.';
export const SUPPORT_PAGE_PATH = '/ayuda';
/** Acción de reCAPTCHA v3: el cliente la pide y el servidor exige que coincida. */
export const SUPPORT_RECAPTCHA_ACTION = 'support';

export const SUPPORT_CATEGORY_LABELS: Readonly<Record<SupportCategory, string>> = {
  billing: 'Pagos y suscripción',
  bug: 'Algo no funciona',
  privacy: 'Privacidad y datos',
  withdrawal: `Desistimiento (${WITHDRAWAL_DAYS} días)`,
  other: 'Otra consulta',
};

const EMAIL_SHAPE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

/**
 * Email público de soporte (NEXT_PUBLIC_SUPPORT_EMAIL). `null` si no está
 * configurado o no parece un email: entonces solo se ofrece el formulario.
 */
export function getSupportEmail(raw: string | undefined = process.env.NEXT_PUBLIC_SUPPORT_EMAIL): string | null {
  const value = raw?.trim();
  return value && EMAIL_SHAPE.test(value) ? value : null;
}
