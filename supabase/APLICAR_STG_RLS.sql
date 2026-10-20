-- BESHY Whisper · RLS hardening en STG (generado 2026-10-21)
-- Pegar entero en el SQL Editor del proyecto STG (ptrngcpsdyxdgcmkkruu). Idempotente: se puede repetir.
--
-- Contiene, sin cambios, supabase/migrations/20261014000002_rls_hardening.sql
-- seguida de supabase/migrations/20261021000002_rls_followups.sql y
-- supabase/migrations/20261021000003_entries_ip_private.sql (entries.ip privada).
--
-- ANTES de pegar:
--   1. supabase/APLICAR_STG.sql ya aplicado (incluye 20261020000001_user_safety).
--   2. Código de cliente de docs/RLS_VERIFICATION.md §5.A desplegado en STG
--      (useDmChat/useInitiativeChat refetch por API, admin vía
--      DELETE /api/admin/entries/[entryId] y PATCH /api/challenges).
--   3. Cliente sin select('*') sobre entries desplegado en STG (PostContext,
--      admin, WhisperForm): tras la última migración anon ya no puede leer entries.ip.
--   4. Confirmar en el .env.local de STG que NEXT_PUBLIC_SUPABASE_URL apunta a
--      ptrngcpsdyxdgcmkkruu y NO al proyecto de PROD (docs/RLS_VERIFICATION.md §6.2).
-- DESPUÉS: verificación de docs/RLS_VERIFICATION.md §2 y §3. Q2 debe seguir dando
-- 12 políticas; entries_select_public con `hidden_at IS NULL` en su qual.
BEGIN;

-- ===== 20261014000002_rls_hardening =====
-- ===================================================================
-- RLS HARDENING (launch readiness, P0-1 / P0-2 de la auditoría 2026-10-14)
--
-- Problema: la anon key va en el bundle del navegador. Con las políticas
-- permisivas de 20250804000011 (USING true) y con las tablas creadas sin RLS
-- (billing, afiliados, habit_*, reposts, challenges...), cualquiera con esa
-- clave podía leer `users` (email, password_hash, reset_token, role), hacer
-- UPDATE de `users` (role='admin'), leer push_tokens, leer TODOS los mensajes
-- directos, borrar entries, concederse Pro en `subscriptions`, etc.
--
-- Principio: anon/authenticated solo conservan lo que el código de cliente
-- usa HOY (inventario completo en docs/RLS_VERIFICATION.md §1). Todo lo demás
-- se revoca. service_role (supabaseAdmin) se salta RLS y conserva GRANT ALL.
--
-- `authenticated` recibe exactamente lo mismo que `anon`: la app no usa
-- Supabase Auth, pero si los signups de GoTrue están activos cualquiera puede
-- obtener un JWT `authenticated` con la anon key. Tratarlo como anon.
--
-- Idempotente: cada tabla se protege con to_regclass() (en PROD aún faltan
-- tablas de billing/afiliados); las políticas se borran todas y se recrean;
-- REVOKE ALL ON TABLE también revoca los privilegios por columna, así que
-- re-ejecutar deja exactamente el mismo estado. No usa BEGIN/COMMIT propio:
-- el SQL Editor y `supabase db push` ya lo envuelven en una transacción.
--
-- Decisiones de criterio (detalle en docs/RLS_VERIFICATION.md §4):
--   1. `users`: NO se revoca SELECT completo todavía. El feed hace un embed
--      `users:user_id(alias,name,profile_photo_url)` con la anon key
--      (PostContext.tsx); revocar rompería el feed. Se usa GRANT SELECT por
--      columna (solo columnas públicas). Se crea además la vista
--      `public_profiles` como destino final; cuando el cliente migre a ella,
--      una migración posterior revoca también las columnas.
--   2. `entries`: SELECT de filas públicas sin cambios (el feed hace
--      select('*')). `ip` sigue siendo legible: restringirlo por columna
--      rompería ese select('*'). Requiere cambio de TS antes.
--   3. Inserción de invitado: se mantiene, pero solo guest=true, user_id NULL,
--      público, con límites de longitud/fecha y solo las columnas que envía
--      WhisperForm.tsx.
--   4. direct_messages / initiative_messages: solo columnas de metadatos
--      (sin `content`) para que Realtime siga avisando de mensajes nuevos.
--      El contenido se lee por API con sesión.
--   5. objectives / entry_habit_snapshots: solo filas cuyo entry es público.
-- ===================================================================

-- -------------------------------------------------------------------
-- 0. Funciones de depuración que nunca debieron quedar (SECURITY DEFINER,
--    test_entry_deletion borraba cualquier entry). Ya se borraron en
--    20250804000011; se repite por si una BD se creó sin esa migración.
-- -------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.test_entry_deletion(UUID);
DROP FUNCTION IF EXISTS public.debug_entry_permissions(UUID);

-- -------------------------------------------------------------------
-- 1. Tablas solo de servidor: RLS activo, sin políticas, sin privilegios
--    para anon/authenticated. Ningún cliente las lee con la anon key
--    (verificado con grep de `@/lib/supabase` el 2026-10-14).
-- -------------------------------------------------------------------
DO $$
DECLARE
  t   TEXT;
  pol RECORD;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    -- billing / producto
    'plans', 'subscriptions', 'app_config', 'founders', 'stripe_events', 'product_events',
    -- afiliados / referidos
    'affiliates', 'referral_codes', 'referrals', 'referral_rewards',
    'affiliate_commissions', 'affiliate_payouts',
    -- cuenta / notificaciones / seguridad
    'push_tokens', 'notifications', 'login_attempts',
    -- social / mensajería (direct_messages va en la sección 6)
    'follows', 'conversations',
    -- hábitos
    'habits', 'habit_logs', 'habit_levels', 'habit_links', 'habit_badges',
    -- manifestaciones
    'manifestations', 'manifestation_logs',
    -- iniciativas (initiative_messages va en la sección 6)
    'initiatives', 'initiative_participants', 'initiative_logs', 'initiative_daily_stats'
  ]
  LOOP
    IF to_regclass(format('public.%I', t)) IS NULL THEN
      RAISE NOTICE 'rls_hardening: tabla public.% no existe, se omite', t;
      CONTINUE;
    END IF;

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);

    FOR pol IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, t);
    END LOOP;

    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;

-- -------------------------------------------------------------------
-- 2. Tablas de lectura pública (solo SELECT, todas las filas).
--    likes / reposts: PostContext.tsx (conteos + canales realtime
--    public:likes / public:reposts), profile/page.tsx.
--    challenges / challenge_entries: useActiveChallenge.ts, Feed.tsx.
--    quotes: datos públicos (sin uso cliente hoy, se deja legible).
-- -------------------------------------------------------------------
DO $$
DECLARE
  t   TEXT;
  pol RECORD;
BEGIN
  FOREACH t IN ARRAY ARRAY['likes', 'reposts', 'challenges', 'challenge_entries', 'quotes']
  LOOP
    IF to_regclass(format('public.%I', t)) IS NULL THEN
      RAISE NOTICE 'rls_hardening: tabla public.% no existe, se omite', t;
      CONTINUE;
    END IF;

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);

    FOR pol IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, t);
    END LOOP;

    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (true)',
      t || '_public_select', t
    );
  END LOOP;
END $$;

-- -------------------------------------------------------------------
-- 3. Tablas hijas de entries: solo filas cuyo entry es público.
--    objectives: ObjectivesList.tsx, SocialShareModal.tsx,
--    profile/page.tsx, useChartData.ts.
--    entry_habit_snapshots: EntryHabitsDisplay.tsx.
--    Antes cualquiera podía leer los objetivos/hábitos de un whisper
--    privado. La subconsulta corre con los permisos de anon, así que la
--    política de entries (solo públicos) también se aplica dentro.
-- -------------------------------------------------------------------
DO $$
DECLARE
  t   TEXT;
  pol RECORD;
BEGIN
  FOREACH t IN ARRAY ARRAY['objectives', 'entry_habit_snapshots']
  LOOP
    IF to_regclass(format('public.%I', t)) IS NULL THEN
      RAISE NOTICE 'rls_hardening: tabla public.% no existe, se omite', t;
      CONTINUE;
    END IF;

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);

    FOR pol IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, t);
    END LOOP;

    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING ('
      || 'EXISTS (SELECT 1 FROM public.entries e WHERE e.id = %I.entry_id AND e.is_private IS NOT TRUE))',
      t || '_public_entry_select', t, t
    );
  END LOOP;
END $$;

-- -------------------------------------------------------------------
-- 4. entries
--    SELECT: solo públicos (igual que antes). Lo usan PostContext.tsx
--    (feed + canal realtime public:entries), WhisperForm.tsx,
--    profile/page.tsx, admin/page.tsx y los hooks de stats/actividad.
--    INSERT: solo invitado (WhisperForm.tsx publishAsGuest). El usuario
--    logueado publica por /api/posts/create (service_role).
--    UPDATE / DELETE: ninguno para anon. admin/page.tsx borraba con la anon
--    key: necesita ruta API (ver docs/RLS_VERIFICATION.md §3).
-- -------------------------------------------------------------------
DO $$
DECLARE
  pol          RECORD;
  insert_cols  TEXT;
  mood_check   TEXT := '';
BEGIN
  IF to_regclass('public.entries') IS NULL THEN
    RAISE NOTICE 'rls_hardening: tabla public.entries no existe, se omite';
    RETURN;
  END IF;

  ALTER TABLE public.entries ENABLE ROW LEVEL SECURITY;

  FOR pol IN
    SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'entries'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.entries', pol.policyname);
  END LOOP;

  REVOKE ALL ON public.entries FROM anon, authenticated;
  GRANT SELECT ON public.entries TO anon, authenticated;
  GRANT ALL ON public.entries TO service_role;

  -- Solo las columnas que envía WhisperForm.tsx publishAsGuest (y que
  -- existan): un invitado no puede fijar id, edited, ni columnas futuras.
  SELECT string_agg(quote_ident(c.column_name), ', ' ORDER BY c.column_name)
    INTO insert_cols
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name = 'entries'
    AND c.column_name IN ('user_id', 'nombre', 'mensaje', 'fecha', 'ip',
                          'franja', 'guest', 'is_private', 'mood');

  IF insert_cols IS NOT NULL THEN
    EXECUTE format('GRANT INSERT (%s) ON public.entries TO anon, authenticated', insert_cols);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'entries' AND column_name = 'mood'
  ) THEN
    mood_check := ' AND (mood IS NULL OR char_length(mood) <= 32)';
  END IF;

  CREATE POLICY entries_select_public ON public.entries
    FOR SELECT TO anon, authenticated
    USING (is_private = false OR is_private IS NULL);

  -- Límites: 300 = MAX_WHISPER_LENGTH (src/lib/constants.ts; char_length
  -- cuenta code points, nunca más que el .length de JS). 100 para el nombre
  -- de invitado (la UI no limita; un nombre >100 es abuso). 64 para la IP
  -- (IPv6 máx. 45; fallback '0.0.0.0'). Fecha ±1 día de now(): el feed se
  -- ordena por `fecha` y sin límite un invitado podía fijar su post arriba
  -- para siempre con fecha 2099.
  EXECUTE
    'CREATE POLICY entries_guest_insert ON public.entries '
    || 'FOR INSERT TO anon, authenticated WITH CHECK ('
    || 'guest IS TRUE AND user_id IS NULL AND is_private IS NOT TRUE'
    || ' AND char_length(mensaje) BETWEEN 1 AND 300'
    || ' AND (nombre IS NULL OR char_length(nombre) <= 100)'
    || ' AND (ip IS NULL OR char_length(ip) <= 64)'
    || ' AND fecha BETWEEN now() - interval ''1 day'' AND now() + interval ''1 day'''
    || mood_check
    || ')';
END $$;

-- -------------------------------------------------------------------
-- 5. users + vista public_profiles
--    Uso cliente actual (todo SELECT, nunca escritura):
--      PostContext.tsx   embed users:user_id(alias, name, profile_photo_url)
--      admin/page.tsx    embed users:user_id(alias)
--      profile/page.tsx  id, alias, bsy_id, name, profile_photo_url, bio (eq id)
--      useFollowCounts   followers_count, following_count (eq id)
--    Se conceden solo esas columnas (+ created_at para la vista). email,
--    password_hash, reset_token*, role, google_id, provider*,
--    notification_preferences, etc. dejan de ser legibles con la anon key.
--    INSERT/UPDATE/DELETE de anon: eliminados (los hace NextAuth / API).
-- -------------------------------------------------------------------
DO $$
DECLARE
  pol          RECORD;
  public_cols  TEXT;
BEGIN
  IF to_regclass('public.users') IS NULL THEN
    RAISE NOTICE 'rls_hardening: tabla public.users no existe, se omite';
    RETURN;
  END IF;

  ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

  FOR pol IN
    SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'users'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.users', pol.policyname);
  END LOOP;

  REVOKE ALL ON public.users FROM anon, authenticated;
  GRANT ALL ON public.users TO service_role;

  SELECT string_agg(quote_ident(c.column_name), ', ' ORDER BY c.ordinal_position)
    INTO public_cols
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name = 'users'
    AND c.column_name IN ('id', 'alias', 'bsy_id', 'name', 'profile_photo_url', 'bio',
                          'created_at', 'followers_count', 'following_count');

  IF public_cols IS NULL THEN
    RAISE EXCEPTION 'rls_hardening: public.users no tiene ninguna columna pública esperada';
  END IF;

  -- Transitorio (decisión 1): column grant para no romper el embed del feed.
  EXECUTE format('GRANT SELECT (%s) ON public.users TO anon, authenticated', public_cols);

  CREATE POLICY users_public_profile_select ON public.users
    FOR SELECT TO anon, authenticated
    USING (true);

  -- Vista destino. Sin security_invoker a propósito: corre con los permisos
  -- de su dueño para seguir funcionando cuando se revoquen las columnas de
  -- `users` a anon. Es segura porque solo proyecta columnas públicas y no
  -- filtra por nada sensible. security_barrier impide que funciones con
  -- efectos laterales en el WHERE del llamante vean filas antes del filtro.
  -- El linter de Supabase la marcará como `security_definer_view`: esperado.
  DROP VIEW IF EXISTS public.public_profiles;
  EXECUTE format(
    'CREATE VIEW public.public_profiles WITH (security_barrier = true) AS SELECT %s FROM public.users',
    public_cols
  );
  COMMENT ON VIEW public.public_profiles IS
    'Perfil público de usuario para lectura con la anon key. Única vía prevista para leer users desde el navegador.';

  REVOKE ALL ON public.public_profiles FROM anon, authenticated;
  GRANT SELECT ON public.public_profiles TO anon, authenticated;
  GRANT ALL ON public.public_profiles TO service_role;
END $$;

-- -------------------------------------------------------------------
-- 6. Tablas con canal Realtime pero contenido privado.
--    useDmChat.ts / useConversations.ts escuchan INSERT en direct_messages;
--    useInitiativeChat.ts escucha INSERT en initiative_messages. Los
--    mensajes se cargan por API con sesión. Realtime filtra las columnas
--    sin privilegio SELECT (has_column_privilege), así que anon recibe el
--    evento SIN `content`: sirve como aviso para recargar por API. Por REST
--    anon solo ve metadatos (id, conversación/iniciativa, fecha), nunca
--    contenido ni remitente. Cambio de TS requerido ANTES de aplicar
--    (docs/RLS_VERIFICATION.md §3): los handlers usan payload.new.content.
-- -------------------------------------------------------------------
DO $$
DECLARE
  spec       RECORD;
  pol        RECORD;
  meta_cols  TEXT;
BEGIN
  FOR spec IN
    SELECT * FROM (VALUES
      ('direct_messages',     ARRAY['id', 'conversation_id', 'created_at']),
      ('initiative_messages', ARRAY['id', 'initiative_id', 'created_at'])
    ) AS v(tbl, cols)
  LOOP
    IF to_regclass(format('public.%I', spec.tbl)) IS NULL THEN
      RAISE NOTICE 'rls_hardening: tabla public.% no existe, se omite', spec.tbl;
      CONTINUE;
    END IF;

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', spec.tbl);

    FOR pol IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = spec.tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, spec.tbl);
    END LOOP;

    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', spec.tbl);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', spec.tbl);

    SELECT string_agg(quote_ident(c.column_name), ', ' ORDER BY c.ordinal_position)
      INTO meta_cols
    FROM information_schema.columns c
    WHERE c.table_schema = 'public'
      AND c.table_name = spec.tbl
      AND c.column_name::text = ANY (spec.cols);

    IF meta_cols IS NULL THEN
      RAISE NOTICE 'rls_hardening: public.% sin columnas de metadatos, queda cerrada', spec.tbl;
      CONTINUE;
    END IF;

    EXECUTE format('GRANT SELECT (%s) ON public.%I TO anon, authenticated', meta_cols, spec.tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (true)',
      spec.tbl || '_realtime_metadata_select', spec.tbl
    );
  END LOOP;
END $$;

-- -------------------------------------------------------------------
-- 7. Funciones RPC: solo service_role. Por defecto Postgres concede
--    EXECUTE a PUBLIC, así que anon podía llamar por /rest/v1/rpc/...
--    p. ej. grant_founder_if_available(<uuid cualquiera>) (SECURITY DEFINER)
--    y agotar las plazas de fundador. Todas se llaman con supabaseAdmin.
--    Se resuelve la firma real desde pg_proc (algunas no tienen migración).
-- -------------------------------------------------------------------
DO $$
DECLARE
  fn RECORD;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS signature
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('grant_founder_if_available', 'cleanup_old_login_attempts',
                        'can_update_name', 'add_like', 'check_like_status', 'get_likes_count')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn.signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn.signature);
  END LOOP;
END $$;

-- -------------------------------------------------------------------
-- 8. Security by default para tablas futuras: Supabase concede ALL a
--    anon/authenticated en cada tabla nueva creada por `postgres`. Así
--    acabaron expuestas las tablas de billing. A partir de aquí una tabla
--    nueva nace cerrada; si el navegador necesita leerla, la migración
--    que la crea debe hacer GRANT SELECT + CREATE POLICY explícitos.
--    service_role mantiene su default (no se toca).
-- -------------------------------------------------------------------
DO $$
BEGIN
  ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE ALL ON TABLES FROM anon, authenticated;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'rls_hardening: sin permiso para ALTER DEFAULT PRIVILEGES de postgres; revisar a mano';
END $$;

-- -------------------------------------------------------------------
-- 9. Aviso de tablas de public que siguen sin RLS (no conocidas aquí).
--    No se tocan a ciegas: revisar a mano con docs/RLS_VERIFICATION.md §2.
-- -------------------------------------------------------------------
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
    ORDER BY c.relname
  LOOP
    RAISE WARNING 'rls_hardening: public.% sigue SIN RLS', r.relname;
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';

-- ===== 20261021000002_rls_followups =====
-- ===================================================================
-- RLS follow-up de 20261014000002_rls_hardening.sql
--
-- Problema: rls_hardening borra TODAS las políticas de `entries` y recrea
-- `entries_select_public` sin la condición `hidden_at IS NULL` que añadió
-- 20261020000001_user_safety.sql. En STG/PROD user_safety se aplica ANTES que
-- rls_hardening (supabase/APLICAR_STG.sql), así que tras el hardening los
-- whispers ocultados por moderación volverían a ser legibles con la anon key
-- (feed, canal realtime public:entries, perfil, objectives y
-- entry_habit_snapshots, cuyas políticas consultan entries como anon).
--
-- Esta migración deja la política en su forma final sea cual sea el orden en
-- que se aplicaron las dos anteriores. Aditiva e idempotente: se puede repetir.
-- No usa BEGIN/COMMIT propio (el SQL Editor y `supabase db push` ya envuelven).
-- ===================================================================

-- Por si user_safety aún no se aplicó en este entorno (misma sentencia, no-op si existe).
ALTER TABLE public.entries ADD COLUMN IF NOT EXISTS hidden_at TIMESTAMPTZ;

DROP POLICY IF EXISTS entries_select_public ON public.entries;
CREATE POLICY entries_select_public ON public.entries
  FOR SELECT TO anon, authenticated
  USING ((is_private = false OR is_private IS NULL) AND hidden_at IS NULL);

NOTIFY pgrst, 'reload schema';

-- ===== 20261021000003_entries_ip_private =====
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

COMMIT;
