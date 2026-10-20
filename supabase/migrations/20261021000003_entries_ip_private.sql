-- ===================================================================
-- entries.ip deja de ser legible con la anon key (RGPD)
--
-- Problema: 20261014000002_rls_hardening.sql concede SELECT a nivel de TABLA
-- sobre `entries` a anon/authenticated (el feed hacía select('*')), así que la
-- IP de cada autor, incluidos los usuarios registrados, es legible por REST con
-- la clave pública del bundle y viaja en los eventos Realtime de
-- `public:entries`. La IP es un dato personal.
--
-- Fix: se retira el SELECT de tabla y se concede SELECT por columna sobre todas
-- las columnas de `entries` EXCEPTO `ip`. El cliente ya no usa select('*') ni
-- select() sobre entries (src/lib/entry-columns.ts lista las columnas
-- concedidas). Consecuencias:
--   * REST: select=* (o un select() sin columnas) desde anon responde 42501
--     "permission denied for table entries"; pedir `ip` explícitamente, igual.
--   * Realtime: los eventos postgres_changes solo incluyen columnas con
--     privilegio SELECT para el rol suscrito, así que `ip` deja de viajar.
--     Los handlers de PostContext solo leen payload.new.user_id y
--     payload.old.id.
--   * INSERT de invitado: el GRANT INSERT por columna (incluye `ip`) y la
--     política entries_guest_insert no cambian. La política referencia `ip` en
--     su WITH CHECK; Postgres no exige privilegio de columna para las
--     columnas que solo aparecen en la expresión de una política. El cliente
--     usa .select('id') para el RETURNING, que sí necesita SELECT en `id`.
--   * Las columnas que se añadan a `entries` en el futuro NO serán legibles por
--     anon hasta que una migración las conceda y se añadan a
--     ENTRY_PUBLIC_COLUMNS (src/lib/entry-columns.ts). Es el comportamiento
--     deseado (security by default).
--   * service_role (supabaseAdmin) conserva GRANT ALL y sigue leyendo `ip`.
--
-- ORDEN: aplicar DESPUÉS de 20261014000002_rls_hardening.sql, que restaura el
-- SELECT de tabla (REVOKE ALL + GRANT SELECT) cada vez que se ejecuta. Si se
-- vuelve a ejecutar el hardening, volver a ejecutar esta migración.
--
-- Despliega antes el cliente sin select('*') (si no, el feed devolvería 42501).
--
-- Idempotente: el REVOKE a nivel de tabla también revoca los privilegios por
-- columna, y las columnas concedidas se recalculan desde information_schema.
-- No usa BEGIN/COMMIT propio.
--
-- Verificación (SQL Editor):
--   SELECT has_column_privilege('anon', 'public.entries', 'ip', 'SELECT');          -- false
--   SELECT has_column_privilege('authenticated', 'public.entries', 'ip', 'SELECT'); -- false
--   SELECT has_column_privilege('anon', 'public.entries', 'mensaje', 'SELECT');     -- true
--   SELECT has_table_privilege('anon', 'public.entries', 'SELECT');                 -- false
--   SELECT has_column_privilege('anon', 'public.entries', 'ip', 'INSERT');          -- true
-- ===================================================================

DO $$
DECLARE
  select_cols TEXT;
BEGIN
  IF to_regclass('public.entries') IS NULL THEN
    RAISE NOTICE 'entries_ip_private: tabla public.entries no existe, se omite';
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'entries' AND column_name = 'ip'
  ) THEN
    RAISE NOTICE 'entries_ip_private: public.entries no tiene columna ip, se omite';
    RETURN;
  END IF;

  SELECT string_agg(quote_ident(c.column_name), ', ' ORDER BY c.ordinal_position)
    INTO select_cols
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name = 'entries'
    AND c.column_name <> 'ip';

  IF select_cols IS NULL THEN
    RAISE EXCEPTION 'entries_ip_private: public.entries solo tiene la columna ip';
  END IF;

  REVOKE SELECT ON public.entries FROM anon, authenticated;
  EXECUTE format('GRANT SELECT (%s) ON public.entries TO anon, authenticated', select_cols);
END $$;

NOTIFY pgrst, 'reload schema';
