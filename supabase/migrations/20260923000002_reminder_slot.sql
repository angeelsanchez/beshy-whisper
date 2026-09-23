-- Fase 3 del plan MVP: un único recordatorio diario en la franja que elija el
-- usuario, en lugar de tres recordatorios fijos (10:00 / 15-18h / 21:30).
-- Aditivo: columna nueva nullable (NULL = franja por defecto 'night').

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS reminder_slot TEXT
  CHECK (reminder_slot IN ('morning', 'afternoon', 'night'));

-- Respeta la intención de quien ya había silenciado recordatorios antes de
-- que existiera la franja única:
-- 1) silenció solo el nocturno pero no el matutino -> su franja pasa a 'morning'.
UPDATE public.users
SET reminder_slot = 'morning'
WHERE reminder_slot IS NULL
  AND notification_preferences ->> 'reminder_night' = 'false'
  AND COALESCE(notification_preferences ->> 'reminder_morning', 'true') <> 'false';

-- 2) silenció ambos -> recordatorio diario desactivado.
UPDATE public.users
SET notification_preferences = COALESCE(notification_preferences, '{}'::jsonb) || '{"reminder_daily": false}'::jsonb
WHERE notification_preferences ->> 'reminder_night' = 'false'
  AND notification_preferences ->> 'reminder_morning' = 'false';
