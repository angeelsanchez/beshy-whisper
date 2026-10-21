-- BESHY Whisper · mensajes de soporte — generado 2026-10-21. Pegar entero en el SQL Editor del proyecto STG (ptrngcpsdyxdgcmkkruu). Idempotente.
BEGIN;
-- Soporte real (docs/research/TEST_USABILIDAD.md, P0-1): el formulario de
-- "Contactar soporte" era un setTimeout que no enviaba nada. Los mensajes se
-- guardan aquí y el equipo los atiende desde Admin → Soporte, respondiendo por
-- email. También es la vía de contacto de las condiciones de /precios
-- (desistimiento y reclamaciones).
-- Solo se accede por API (src/lib/support.ts con supabaseAdmin).
-- Aditiva e idempotente.

CREATE TABLE IF NOT EXISTS public.support_messages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- NULL para invitados o si la cuenta se borra: el mensaje se conserva
  -- porque puede documentar un desistimiento o una reclamación.
  user_id     UUID REFERENCES public.users(id) ON DELETE SET NULL,
  -- Email de respuesta: el que escribe el invitado o el de la cuenta.
  email       TEXT CHECK (email IS NULL OR char_length(email) <= 255),
  category    TEXT NOT NULL CHECK (category IN ('billing', 'bug', 'privacy', 'withdrawal', 'other')),
  message     TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 4000),
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  answered_at TIMESTAMPTZ
);

-- Límite por usuario (count en la última hora).
CREATE INDEX IF NOT EXISTS support_messages_user_created_idx
  ON public.support_messages (user_id, created_at DESC)
  WHERE user_id IS NOT NULL;
-- Límite por email de invitado (count en la última hora).
CREATE INDEX IF NOT EXISTS support_messages_email_created_idx
  ON public.support_messages (email, created_at DESC);
-- Cola del panel de admin.
CREATE INDEX IF NOT EXISTS support_messages_status_created_idx
  ON public.support_messages (status, created_at DESC);

ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.support_messages FROM anon, authenticated;
GRANT ALL ON public.support_messages TO service_role;

COMMIT;
