export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const STRIPE_PRICE_ID_REGEX = /^price_[A-Za-z0-9]+$/;

export const APP_ENV = process.env.NEXT_PUBLIC_APP_ENV ?? 'production';
export const IS_STAGING = APP_ENV === 'staging';
export const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL ?? 'https://whisper.beshy.es';

export const MORNING_REMINDER_START = 600;
export const MORNING_REMINDER_END = 630;
export const AFTERNOON_REMINDER_START = 900;
export const AFTERNOON_REMINDER_END = 930;
export const NIGHT_REMINDER_START = 1290;
export const NIGHT_REMINDER_END = 1320;

export const NIGHT_FRANJA_START_HOUR = 18;

// Hides like/repost counts on other people's whispers (anti-dopamine); set to true to revert.
export const SHOW_PUBLIC_COUNTS = false;

export const INSTALL_PROMPT_MIN_VISITS = 3;
export const APP_VISIT_COUNT_KEY = 'appVisitCount';
export const APP_VISIT_COUNTED_KEY = 'appVisitCounted';

export const MAX_WHISPER_LENGTH = 300;

/** Las semanas empiezan en lunes (es-ES). Índice de `Date.getDay()`: 0 = domingo, 1 = lunes. */
export const WEEK_STARTS_ON = 1;
