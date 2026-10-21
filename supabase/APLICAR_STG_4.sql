-- BESHY Whisper · aviso de fin de sesión de foco — generado 2026-10-21. Pegar entero en el SQL Editor del proyecto STG (ptrngcpsdyxdgcmkkruu). Idempotente.
BEGIN;
-- Aviso push de "sesión completada" (docs/research/ESTUDIO_RESENAS.md, P0: nadie
-- avisa de que una sesión de foco ha terminado con la PWA en segundo plano).
-- `end_notified_at` marca que el cron /api/cron/focus-ends ya avisó de esa sesión;
-- se reclama con un UPDATE condicional (… WHERE end_notified_at IS NULL) para que
-- cada sesión reciba como mucho un aviso. Solo lo escribe src/lib/focus-end-notices.ts
-- con supabaseAdmin; si esta migración no está aplicada, el cron no envía nada y lo
-- registra una vez en el log.
-- Aditivo e idempotente. La tabla ya tiene RLS y ningún grant a anon/authenticated.

ALTER TABLE public.focus_sessions
  ADD COLUMN IF NOT EXISTS end_notified_at TIMESTAMPTZ;

-- Solo las sesiones con duración que siguen en marcha y sin avisar: el cron las
-- consulta cada minuto.
CREATE INDEX IF NOT EXISTS idx_focus_sessions_pending_end_notice
  ON public.focus_sessions (started_at)
  WHERE status = 'running' AND planned_minutes IS NOT NULL AND end_notified_at IS NULL;

COMMIT;
