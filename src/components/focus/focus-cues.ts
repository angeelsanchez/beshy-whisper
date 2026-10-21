import { logger } from '@/lib/logger';

/**
 * Señales tranquilas del final de una sesión de foco cuando la app está a la vista:
 * una vibración corta y un único tono suave generado con Web Audio (sin fichero).
 * Las preferencias viven en este navegador (localStorage); los ids ya avisados, en
 * sessionStorage, para que cada sesión suene una sola vez aunque se recargue.
 */

export const FOCUS_END_SOUND_KEY = 'beshy-focus-end-sound';
export const FOCUS_WAKE_LOCK_KEY = 'beshy-focus-wake-lock';
export const FOCUS_END_CUED_KEY = 'beshy-focus-end-cued';

const STORED_ON = 'on';
const STORED_OFF = 'off';
const MAX_REMEMBERED_SESSIONS = 20;

const VIBRATION_PATTERN_MS: readonly number[] = [200];
const CHIME_FREQUENCY_HZ = 660;
const CHIME_DURATION_S = 0.4;
const CHIME_ATTACK_S = 0.02;
const CHIME_PEAK_GAIN = 0.08;
const CHIME_FLOOR_GAIN = 0.0001;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function readFlag(key: string, fallback: boolean): boolean {
  try {
    const value = globalThis.localStorage?.getItem(key);
    if (value === STORED_ON) return true;
    if (value === STORED_OFF) return false;
  } catch {
    // Almacenamiento bloqueado (modo privado): se usa el valor por defecto.
  }
  return fallback;
}

function writeFlag(key: string, value: boolean): void {
  try {
    globalThis.localStorage?.setItem(key, value ? STORED_ON : STORED_OFF);
  } catch {
    // Sin almacenamiento la preferencia dura lo que la pestaña.
  }
}

/** "Sonido al terminar": activado por defecto. */
export function readEndSoundEnabled(): boolean {
  return readFlag(FOCUS_END_SOUND_KEY, true);
}

export function writeEndSoundEnabled(value: boolean): void {
  writeFlag(FOCUS_END_SOUND_KEY, value);
}

/** "Mantener la pantalla encendida": desactivado por defecto (gasta batería). */
export function readWakeLockPreference(): boolean {
  return readFlag(FOCUS_WAKE_LOCK_KEY, false);
}

export function writeWakeLockPreference(value: boolean): void {
  writeFlag(FOCUS_WAKE_LOCK_KEY, value);
}

function readCuedIds(): string[] {
  try {
    const parsed: unknown = JSON.parse(globalThis.sessionStorage?.getItem(FOCUS_END_CUED_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function hasCuedSession(sessionId: string): boolean {
  return readCuedIds().includes(sessionId);
}

export function rememberCuedSession(sessionId: string): void {
  const ids = [...readCuedIds().filter((id) => id !== sessionId), sessionId].slice(-MAX_REMEMBERED_SESSIONS);
  try {
    globalThis.sessionStorage?.setItem(FOCUS_END_CUED_KEY, JSON.stringify(ids));
  } catch {
    // Sin sessionStorage puede volver a sonar tras recargar; no es grave.
  }
}

export function prefersReducedMotion(): boolean {
  return typeof globalThis.matchMedia === 'function' && globalThis.matchMedia(REDUCED_MOTION_QUERY).matches;
}

export function vibrateFocusEnd(): boolean {
  if (prefersReducedMotion()) return false;
  const nav = globalThis.navigator as Navigator | undefined;
  if (!nav || typeof nav.vibrate !== 'function') return false;
  return nav.vibrate([...VIBRATION_PATTERN_MS]);
}

type AudioContextConstructor = new () => AudioContext;

function audioContextConstructor(): AudioContextConstructor | null {
  const scope = globalThis as typeof globalThis & { readonly webkitAudioContext?: AudioContextConstructor };
  return scope.AudioContext ?? scope.webkitAudioContext ?? null;
}

/** Un solo tono senoidal de ~400 ms con entrada y salida suaves. */
export function playFocusChime(): boolean {
  const Ctor = audioContextConstructor();
  if (!Ctor) return false;
  try {
    const context = new Ctor();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime;
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(CHIME_FREQUENCY_HZ, start);
    gain.gain.setValueAtTime(CHIME_FLOOR_GAIN, start);
    gain.gain.exponentialRampToValueAtTime(CHIME_PEAK_GAIN, start + CHIME_ATTACK_S);
    gain.gain.exponentialRampToValueAtTime(CHIME_FLOOR_GAIN, start + CHIME_DURATION_S);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.onended = () => {
      void context.close().catch(() => undefined);
    };
    void context.resume().catch(() => undefined);
    oscillator.start(start);
    oscillator.stop(start + CHIME_DURATION_S);
    return true;
  } catch (error) {
    logger.warn('Could not play focus end chime', { detail: error instanceof Error ? error.message : String(error) });
    return false;
  }
}
