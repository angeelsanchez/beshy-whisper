export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const APP_ENV = process.env.NEXT_PUBLIC_APP_ENV ?? 'production';
export const IS_STAGING = APP_ENV === 'staging';
export const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL ?? 'https://whisper.beshy.es';

export const MORNING_REMINDER_START = 600;
export const MORNING_REMINDER_END = 630;
export const STREAK_WARNING_START = 900;
export const STREAK_WARNING_END = 1081;
export const NIGHT_REMINDER_START = 1290;
export const NIGHT_REMINDER_END = 1320;
