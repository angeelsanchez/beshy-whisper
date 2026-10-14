# Verificación de RLS — migración `20261014000002_rls_hardening.sql`

Estado: **migración escrita, NO aplicada** en ninguna base de datos (ni STG ni PROD).
Se probó en un Postgres 15 local desechable con un esquema que imita el de Supabase
(roles `anon`/`authenticated`/`service_role`, default privileges de Supabase, las
migraciones anteriores y las políticas permisivas de `20250804000011`), dos veces
seguidas (idempotencia) y también contra una BD sin las tablas de billing/afiliados
(caso PROD). Realtime y PostgREST no se pudieron probar ahí: hay que verificarlos en
STG con §3 y §4.

Orden de despliegue obligatorio (ver §6): primero los cambios de cliente de §5.A,
después la migración en STG, la verificación de este documento y, solo con
aprobación explícita, PROD.

---

## 1. Inventario: qué hace hoy el navegador con la anon key

Obtenido con `grep -rn "from '@/lib/supabase'" src` (2026-10-14). Ninguna ruta API ni
server component usa el cliente anon; todos los `.rpc()` van por `supabaseAdmin`.

| Archivo:línea | Tabla | Operación | Tras la migración |
|---|---|---|---|
| `src/context/PostContext.tsx:152-162` | `entries` + embed `users:user_id(alias, name, profile_photo_url)` | SELECT `*` | OK (entries públicas; columnas públicas de users) |
| `src/context/PostContext.tsx:225-235` | `entries` + embed `users:user_id(alias, name)` | SELECT `*` | OK |
| `src/context/PostContext.tsx:71-76` | `likes` | SELECT `entry_id` | OK |
| `src/context/PostContext.tsx:114-119` | `reposts` | SELECT `entry_id` | OK |
| `src/context/PostContext.tsx:314-323` | `entries` | Realtime `public:entries` INSERT/DELETE | OK (solo filas públicas) |
| `src/context/PostContext.tsx:331-337` | `likes` | Realtime `public:likes` INSERT/DELETE | OK |
| `src/context/PostContext.tsx:342-348` | `reposts` | Realtime `public:reposts` INSERT/DELETE | OK |
| `src/components/WhisperForm.tsx:358-365` | `entries` | SELECT `id` | OK |
| `src/components/WhisperForm.tsx:508-518` | `entries` | **INSERT** invitado + `.select()` | OK con la política `entries_guest_insert` (ver §4.3) |
| `src/components/Feed.tsx:236` | `entries` | SELECT count (head) | OK |
| `src/components/Feed.tsx:301-303` | `challenge_entries` | SELECT `entry_id` | OK |
| `src/components/ObjectivesList.tsx:61-63, 169-171, 215-217` | `objectives` | SELECT `*` por `entry_id` | OK si el entry es público (§4.5) |
| `src/components/SocialShareModal.tsx:49-51` | `objectives` | SELECT `*` | OK si el entry es público |
| `src/components/EntryHabitsDisplay.tsx:44-46` | `entry_habit_snapshots` | SELECT `*` por `entry_id` | OK si el entry es público |
| `src/app/(app)/profile/page.tsx:394-397` | `users` | SELECT `id, alias, bsy_id, name, profile_photo_url, bio` | OK (columnas concedidas) |
| `src/app/(app)/profile/page.tsx:415-417` | `entries` | SELECT | OK |
| `src/app/(app)/profile/page.tsx:437-441` | `objectives` | SELECT `id` por `user_id`, `done` | Cuenta solo objetivos de entries públicos (§4.5) |
| `src/app/(app)/profile/page.tsx:465-467` | `likes` | SELECT | OK |
| `src/app/(app)/profile/page.tsx:502-504` | `objectives` | SELECT `*` | OK |
| `src/app/(app)/admin/page.tsx:90-98` | `entries` + embed `users(alias)` | SELECT | OK (como hoy: solo públicas) |
| `src/app/(app)/admin/page.tsx:115-120` | `entries` | **DELETE** | **ROTO**: `permission denied` → necesita ruta API (§5.A.3) |
| `src/app/(app)/admin/page.tsx:185-189` | `challenges` | **UPDATE** `is_active` | **ROTO** (falla en silencio) → necesita ruta API (§5.A.4) |
| `src/hooks/useActiveChallenge.ts:23-25, 42-44` | `challenges`, `challenge_entries` | SELECT | OK |
| `src/hooks/useActivityData.ts:46-48` | `entries` | SELECT | OK |
| `src/hooks/useChartData.ts:54-56, 106-108` | `entries` | SELECT | OK |
| `src/hooks/useChartData.ts:151-153` | `objectives` | SELECT `done, created_at` por `user_id` | Cuenta solo objetivos de entries públicos (§4.5) |
| `src/hooks/useDailyPostStatus.ts:41-43` | `entries` | SELECT | OK |
| `src/hooks/useOnThisDay.ts:68-70` | `entries` | SELECT | OK |
| `src/hooks/useFollowCounts.ts:26-28` | `users` | SELECT `followers_count, following_count` | OK |
| `src/hooks/useConversations.ts:65-72` | `direct_messages` | Realtime INSERT (solo dispara un refetch por API) | OK: el evento llega sin `content` |
| `src/hooks/useDmChat.ts:156-163` (handler `:85-150`) | `direct_messages` | Realtime INSERT, **usa `payload.new.content`** | **Requiere cambio** (§5.A.1) |
| `src/hooks/useInitiativeChat.ts:139-145` (handler `:97-136`) | `initiative_messages` | Realtime INSERT, **usa `payload.new.content`** | **Requiere cambio** (§5.A.2) |
| `src/hooks/useStats.ts:37-39` | `users` | SELECT `*` count (head) | **ROTO** (`select *` pide columnas no concedidas). Hook sin uso: nadie lo importa |

El navegador **nunca** escribe en `users`, `push_tokens`, `notifications`, `objectives`,
`likes`, `follows`, ni en ninguna tabla de hábitos, manifestaciones, iniciativas,
mensajes o billing: todo eso va por rutas API con `supabaseAdmin`. Por eso se les retiran
todos los privilegios de escritura a anon. La única escritura directa que queda es la del
invitado en `entries`.

---

## 2. Consultas SQL de verificación (SQL Editor, tras aplicar)

Probadas en el Postgres local. Resultado esperado indicado en cada una.

```sql
-- Q1. RLS por tabla. Esperado: rls = true en TODAS las tablas de public.
--     Cualquier fila con rls = false es una tabla que esta migración no conocía:
--     revisar a mano (la migración también emite un WARNING por cada una).
SELECT c.relname AS tabla, c.relrowsecurity AS rls, c.relforcerowsecurity AS force_rls
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
ORDER BY c.relrowsecurity, c.relname;

-- Q2. Políticas. Esperado: exactamente estas 12 (todas TO anon, authenticated):
--   challenge_entries_public_select, challenges_public_select, likes_public_select,
--   quotes_public_select, reposts_public_select                         (SELECT, true)
--   objectives_public_entry_select, entry_habit_snapshots_public_entry_select
--                                                       (SELECT, entry público)
--   entries_select_public (SELECT), entries_guest_insert (INSERT)
--   users_public_profile_select (SELECT, true)
--   direct_messages_realtime_metadata_select, initiative_messages_realtime_metadata_select
-- Ninguna política UPDATE / DELETE / ALL. Ninguna con roles = {public}.
SELECT tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename, cmd, policyname;

-- Q3. Privilegios de anon por tabla. Esperado:
--   sel = true solo en: entries, likes, reposts, challenges, challenge_entries,
--     quotes, objectives, entry_habit_snapshots, public_profiles.
--   sel = false pero sel_alguna_col = true en: users, direct_messages,
--     initiative_messages (grants por columna).
--   ins_alguna_col = true SOLO en entries. upd y del = false en TODAS.
SELECT c.relname AS tabla,
       has_table_privilege('anon', c.oid, 'SELECT') AS sel,
       has_table_privilege('anon', c.oid, 'INSERT') AS ins,
       has_table_privilege('anon', c.oid, 'UPDATE') AS upd,
       has_table_privilege('anon', c.oid, 'DELETE') AS del,
       has_any_column_privilege('anon', c.oid, 'SELECT') AS sel_alguna_col,
       has_any_column_privilege('anon', c.oid, 'INSERT') AS ins_alguna_col
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm')
ORDER BY c.relname;

-- Q4. Grants por columna. Esperado (para anon y authenticated):
--   users SELECT: alias, bio, bsy_id, created_at, followers_count, following_count,
--                 id, name, profile_photo_url
--   entries INSERT: fecha, franja, guest, ip, is_private, mensaje, mood, nombre, user_id
--   direct_messages SELECT: conversation_id, created_at, id
--   initiative_messages SELECT: created_at, id, initiative_id
--   (entries SELECT aparece con todas las columnas: es el grant de tabla)
SELECT grantee, table_name, privilege_type,
       string_agg(column_name, ', ' ORDER BY column_name) AS columnas
FROM information_schema.column_privileges
WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated')
  AND table_name IN ('users', 'entries', 'direct_messages', 'initiative_messages')
GROUP BY grantee, table_name, privilege_type
ORDER BY table_name, privilege_type, grantee;

-- Q5. Funciones ejecutables por anon. Esperado: anon_execute = false en
--   grant_founder_if_available, cleanup_old_login_attempts, can_update_name,
--   add_like, check_like_status, get_likes_count. Revisar a mano cualquier otra con
--   security_definer = true y anon_execute = true (no tiene migración aquí).
SELECT p.oid::regprocedure AS funcion, p.prosecdef AS security_definer,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.prorettype <> 'trigger'::regtype
ORDER BY 3 DESC, 1::text;

-- Q6. Comprobación puntual de columnas sensibles. Esperado: f, f, f, t, f.
SELECT has_column_privilege('anon', 'public.users', 'email', 'SELECT') AS email,
       has_column_privilege('anon', 'public.users', 'password_hash', 'SELECT') AS password_hash,
       has_column_privilege('anon', 'public.users', 'role', 'SELECT') AS role,
       has_column_privilege('anon', 'public.users', 'alias', 'SELECT') AS alias_debe_ser_true,
       has_column_privilege('anon', 'public.direct_messages', 'content', 'SELECT') AS dm_content;

-- Q7. Default privileges. Esperado: la fila de tipo 'r' (tablas) del dueño postgres
--   ya NO incluye anon= ni authenticated= (sí service_role=).
SELECT defaclrole::regrole AS dueno, defaclobjtype AS tipo, defaclacl
FROM pg_default_acl d JOIN pg_namespace n ON n.oid = d.defaclnamespace
WHERE n.nspname = 'public';

-- Q8. Tablas publicadas en Realtime (para cruzar con §1).
SELECT schemaname, tablename FROM pg_publication_tables
WHERE pubname = 'supabase_realtime' ORDER BY tablename;

-- Q9. Storage (fuera del alcance de esta migración, revisar): políticas del bucket avatars.
SELECT policyname, cmd, roles, qual, with_check
FROM pg_policies WHERE schemaname = 'storage' ORDER BY policyname;
```

Además: Dashboard → Advisors → Security Advisor. Esperado: desaparecen
`rls_disabled_in_public` y `sensitive_columns_exposed`. Aparecerá
`security_definer_view` para `public.public_profiles`: es intencionado (§4.1).

---

## 3. Prueba manual con la anon key (curl contra STG)

```bash
SUPA="https://<ref>.supabase.co"          # NEXT_PUBLIC_SUPABASE_URL de STG
ANON="<anon key>"                          # NEXT_PUBLIC_SUPABASE_ANON_KEY (es pública)
# Clave nueva `sb_publishable_...` (STG): basta con la cabecera apikey.
H=(-H "apikey: $ANON")
# Clave legacy JWT `eyJ...` (PROD hoy): añadir también Authorization.
# H=(-H "apikey: $ANON" -H "Authorization: Bearer $ANON")
q() { curl -s -o /dev/stdout -w '  -> HTTP %{http_code}\n' "${H[@]}" "$@"; }
```

PostgREST responde **401** con `"code":"42501"` cuando a anon le falta el privilegio
(o una fila nueva viola una política), y **200 `[]`** cuando la política filtra todas
las filas.

### 3.1 Debe fallar (antes de la migración, todas devuelven datos o 2xx)

| # | Comando | Esperado |
|---|---|---|
| 1 | `q "$SUPA/rest/v1/users?select=email,password_hash,role&limit=1"` | 401, 42501 |
| 2 | `q "$SUPA/rest/v1/users?select=*&limit=1"` | 401, 42501 |
| 3 | `q -X PATCH "$SUPA/rest/v1/users?id=eq.<uuid>" -H 'Content-Type: application/json' -d '{"role":"admin"}'` | 401, 42501 |
| 4 | `q "$SUPA/rest/v1/push_tokens?select=*&limit=1"` | 401 |
| 5 | `q "$SUPA/rest/v1/notifications?select=*&limit=1"` | 401 |
| 6 | `q "$SUPA/rest/v1/direct_messages?select=content&limit=1"` | 401 |
| 7 | `q "$SUPA/rest/v1/conversations?select=*&limit=1"` | 401 |
| 8 | `q "$SUPA/rest/v1/subscriptions?select=*&limit=1"` | 401 (en PROD, si la tabla no existe todavía: 404 `PGRST205`) |
| 9 | `q -X POST "$SUPA/rest/v1/subscriptions" -H 'Content-Type: application/json' -d '{"user_id":"<uuid>","plan_code":"pro","status":"active"}'` | 401 |
| 10 | `q "$SUPA/rest/v1/app_config?select=*"` / `affiliates` / `stripe_events` / `founders` / `habits` / `habit_logs` / `manifestations` / `follows` / `initiatives` / `login_attempts` | 401 en todas |
| 11 | `q -X DELETE "$SUPA/rest/v1/entries?id=eq.<uuid de un entry de prueba>"` | 401 |
| 12 | `q -X PATCH "$SUPA/rest/v1/entries?id=eq.<uuid>" -H 'Content-Type: application/json' -d '{"mensaje":"x"}'` | 401 |
| 13 | `q -X POST "$SUPA/rest/v1/likes" -H 'Content-Type: application/json' -d '{"user_id":"<uuid>","entry_id":"<uuid>"}'` | 401 |
| 14 | `q -X POST "$SUPA/rest/v1/rpc/grant_founder_if_available" -H 'Content-Type: application/json' -d '{"p_user_id":"<uuid>"}'` | 401 (o 404 si la función no existe en ese entorno) |
| 15 | `q -X POST "$SUPA/rest/v1/entries" -H 'Content-Type: application/json' -d '{"user_id":"<uuid real>","mensaje":"suplanto","franja":"DIA","guest":true}'` | 401 (política) |
| 16 | `q -X POST "$SUPA/rest/v1/entries" -H 'Content-Type: application/json' -d '{"mensaje":"arriba siempre","franja":"DIA","guest":true,"fecha":"2099-01-01T00:00:00Z"}'` | 401 (política) |
| 17 | `q "$SUPA/rest/v1/objectives?select=text&entry_id=eq.<uuid de un entry PRIVADO>"` | 200 `[]` |

### 3.2 Debe seguir funcionando

| # | Comando | Esperado |
|---|---|---|
| 18 | `q "$SUPA/rest/v1/entries?select=*,users:user_id(alias,name,profile_photo_url)&order=fecha.desc&limit=3"` | 200 con datos (es la query del feed) |
| 19 | `q "$SUPA/rest/v1/users?select=id,alias,bsy_id,name,profile_photo_url,bio&id=eq.<uuid>"` | 200, 1 fila |
| 20 | `q "$SUPA/rest/v1/users?select=followers_count,following_count&id=eq.<uuid>"` | 200 |
| 21 | `q "$SUPA/rest/v1/public_profiles?select=*&limit=3"` | 200 |
| 22 | `q "$SUPA/rest/v1/likes?select=entry_id&limit=3"`, ídem `reposts`, `challenges`, `challenge_entries` | 200 |
| 23 | `q "$SUPA/rest/v1/direct_messages?select=id,conversation_id,created_at&limit=1"` | 200 (solo metadatos) |
| 24 | Invitado: `q -X POST "$SUPA/rest/v1/entries?select=*" -H 'Prefer: return=representation' -H 'Content-Type: application/json' -d '{"user_id":null,"nombre":"QA RLS","mensaje":"prueba rls","fecha":"'"$(date -u +%FT%TZ)"'","ip":"0.0.0.0","franja":"NOCHE","guest":true,"is_private":false,"mood":null}'` | 201 con la fila. **Borrarla después** desde el SQL Editor: `DELETE FROM entries WHERE nombre = 'QA RLS' AND guest;` |

### 3.3 Prueba en la app (STG, navegador)

1. Feed sin sesión y con sesión: carga, nombres/avatares visibles, contadores de likes y
   reposts, un like nuevo desde otra sesión aparece en vivo.
2. Modo invitado: publicar un whisper. Debe aparecer en el feed.
3. Perfil propio y ajeno: datos, whispers, objetivos, contador de seguidores.
4. DM entre dos usuarios con follow mutuo, cada uno en una ventana: el mensaje del otro
   aparece sin recargar. En DevTools → Network → WS, el frame `postgres_changes` de
   `direct_messages` debe traer `record` **solo** con `id`, `conversation_id`,
   `created_at` (sin `content`). Si no llega ningún frame, Realtime no acepta grants por
   columna en esta versión: el cambio §5.A.1 debe pasar a polling (sin impacto de
   privacidad, solo de UX).
5. Chat de iniciativa: igual que el punto 4 con `initiative_messages`.
6. Admin: borrar un whisper y activar/desactivar un reto (requiere §5.A.3 y §5.A.4).

---

## 4. Decisiones de criterio (para revisión)

1. **`users` con grant por columna, no REVOKE total.** Lo pedido era revocar SELECT de
   `users` a anon y exponer solo la vista. Hacerlo hoy rompe el feed: `PostContext.tsx`
   hace el embed `users:user_id(...)` contra la tabla, y también `profile/page.tsx`,
   `useFollowCounts.ts` y `admin/page.tsx` la leen. Con `GRANT SELECT (columnas)` anon
   no puede leer `email`, `password_hash`, `reset_token*`, `role`, `google_id`,
   `notification_preferences`… y los selects explícitos del cliente siguen funcionando.
   Cualquier `select('*')` sobre `users` desde el navegador falla (solo `useStats.ts`,
   que no se usa). Una columna nueva en `users` nace no legible por anon.
   La vista `public_profiles` queda creada como destino final; tras §5.B.1 una migración
   posterior hace `REVOKE SELECT ON public.users FROM anon, authenticated` (§7).
   La vista corre con los permisos de su dueño (no `security_invoker`) para que siga
   funcionando después de ese REVOKE; por eso el Advisor la marca. Solo proyecta columnas
   públicas, con `security_barrier`.
2. **`entries.ip` sigue legible por anon** (y viaja en los eventos Realtime). Cerrarlo
   por columna rompería el `select('*')` del feed. Es un dato personal (RGPD): ver §5.B.2.
3. **Inserción de invitado directa (se mantiene).** Política `entries_guest_insert`:
   `guest = true`, `user_id IS NULL`, no privado, `mensaje` de 1 a 300 caracteres
   (`MAX_WHISPER_LENGTH`), `nombre` ≤ 100, `ip` ≤ 64, `mood` ≤ 32, `fecha` a ±1 día de
   `now()`, y grant INSERT solo en las 9 columnas que envía `WhisperForm.tsx`. Se fija el
   límite de fecha porque el feed se ordena por `fecha` y un invitado podía clavar su
   post arriba con fecha 2099. Riesgos aceptados: un nombre de invitado de más de 100
   caracteres o un reloj del dispositivo desfasado más de un día impiden publicar. Sigue
   sin rate limit ni reCAPTCHA en servidor (cualquiera puede hacer spam con curl): §5.B.3.
4. **`direct_messages` / `initiative_messages`: solo metadatos.** Antes cualquiera leía
   el contenido de TODOS los mensajes directos por REST. Ahora anon solo ve `id`,
   `conversation_id`/`initiative_id` y `created_at` (ni `content` ni remitente), lo
   justo para que Realtime avise de que hay un mensaje nuevo. Se filtra el metadato "hay
   un mensaje en la conversación X a tal hora", pero sin `conversations` (revocada) no
   se sabe entre quién. Sin el cambio §5.A.1/§5.A.2 el receptor vería burbujas vacías.
5. **`objectives` y `entry_habit_snapshots` solo de entries públicos.** Antes se podían
   leer los objetivos y hábitos de los whispers privados de cualquiera. Efecto lateral:
   el contador de objetivos completados del perfil (`profile/page.tsx:437`) y la gráfica
   de objetivos (`useChartData.ts:151`) dejan de contar los objetivos ligados a whispers
   privados del propio usuario. Los whispers privados del propio usuario ya no eran
   visibles para el cliente anon antes de esta migración, así que el feed y el perfil no
   cambian. Arreglo exacto: §5.B.4.
6. **`likes`, `reposts`, `challenge_entries` siguen legibles al completo**, también filas
   ligadas a entries privados (solo ids, nunca contenido). Restringirlos cambiaría
   contadores visibles; prefiero la lectura algo más amplia.
7. **`challenges` legible al completo** (incluidos inactivos): es contenido público
   creado por admins.
8. **Tablas que el navegador no usa, cerradas del todo**, aunque antes tuvieran una
   política de lectura pública: `initiatives`, `initiative_participants`,
   `initiative_logs`, `initiative_daily_stats`, `follows`, `habits`, `habit_logs`,
   `manifestations`, `manifestation_logs`, `conversations`. `follows` admitía INSERT de
   anon: cualquiera podía fabricar un follow mutuo y abrir un DM con cualquier usuario.
9. **`authenticated` = `anon`.** La app no usa Supabase Auth, pero si los signups de
   GoTrue están activos cualquiera consigue un JWT `authenticated` con la anon key.
   Tratar ambos igual cierra esa puerta. Además: desactivar los signups (§8).
10. **Default privileges.** Supabase concede ALL a anon/authenticated en cada tabla nueva
    creada por `postgres`. Por eso aparecieron expuestas las tablas de billing. La
    migración lo revoca para tablas futuras: **toda migración nueva que cree una tabla
    que el navegador deba leer tiene que incluir su `GRANT SELECT ... TO anon` y su
    `CREATE POLICY` explícitos.** No se tocan los defaults de funciones ni secuencias.
11. **Funciones RPC solo para service_role.** `grant_founder_if_available` es SECURITY
    DEFINER y era invocable por anon con cualquier `user_id` (agotar las plazas de
    fundador). Se revoca EXECUTE de PUBLIC/anon/authenticated en las 6 RPC del código.
12. **Sin `FORCE ROW LEVEL SECURITY`**: los triggers SECURITY DEFINER (contadores de
    follows, `last_message_at`) corren como dueño de las tablas y deben seguir
    saltándose RLS.

---

## 5. Cambios de cliente necesarios (NO hechos: este agente no toca TypeScript)

### A. Bloqueantes: desplegar ANTES de aplicar la migración (compatibles con la BD actual)

1. **`src/hooks/useDmChat.ts:85-150`** (`handleRealtimeInsert`): no usar
   `payload.new.content` ni `payload.new.sender_id` (no llegan). Al recibir un evento
   cuyo `id` no esté en `pendingIdsRef` ni en `messages`, recargar la última página
   con `fetch('/api/messages/${conversationId}?limit=30')` y fusionar por `id`
   (sustituyendo los `temp-` del usuario actual). Mantener el filtro
   `conversation_id === conversationId`.
2. **`src/hooks/useInitiativeChat.ts:97-136`**: lo mismo con
   `/api/initiatives/${initiativeId}/messages?limit=30`.
3. **`src/app/(app)/admin/page.tsx:115-120`** (`deleteEntry`): anon ya no puede borrar.
   Llamar a una ruta API de admin (por ejemplo `DELETE /api/admin/entries?entryId=`,
   con `session.user.role === 'admin'` → si no, 403, Zod `uuid`, `supabaseAdmin`).
   `/api/posts/delete` no sirve tal cual: exige ser el autor.
4. **`src/app/(app)/admin/page.tsx:185-189`** (`toggleChallengeActive`): añadir
   `PATCH` a `src/app/api/challenges/route.ts` (solo admin, Zod
   `{ challengeId: uuid, isActive: boolean }`) y usarlo. Ahora mismo el fallo sería
   silencioso: el código ignora el error y la UI no cambia.

### B. Recomendados (no rompen nada hoy; permiten cerrar más en una migración posterior)

1. Leer perfiles desde la vista: `PostContext.tsx:152-162` y `:225-235`,
   `admin/page.tsx:90-98` (el embed `users:user_id(...)` → leer `entries` y luego
   `public_profiles?id=in.(...)`, o embed `public_profiles!user_id(...)` si PostgREST
   detecta la relación a través de la vista; comprobarlo en STG),
   `profile/page.tsx:394-397` y `useFollowCounts.ts:26-28` → `.from('public_profiles')`.
   Después: migración de §7.
2. `entries`: sustituir `select('*')` por una lista explícita sin `ip` en
   `PostContext.tsx:154`, `PostContext.tsx:227` y `admin/page.tsx:92`; `WhisperForm.tsx:518`
   `.select()` → `.select('id')`. Después, una migración puede pasar entries a
   `GRANT SELECT (columnas sin ip)` y `ip` deja de viajar también por Realtime.
3. Invitados: crear `POST /api/posts/guest` (Zod, verificación reCAPTCHA en servidor,
   rate limit propio, IP tomada de `x-real-ip` en servidor y no del cliente) y usarla en
   `WhisperForm.tsx:508-518`. Después: `DROP POLICY entries_guest_insert` y
   `REVOKE INSERT ON public.entries FROM anon, authenticated`.
4. Estadísticas exactas del propio usuario: mover `profile/page.tsx:437-441` (cuando el
   perfil es el propio) y `useChartData.ts:151-153` a una ruta API con sesión
   (`supabaseAdmin`, `user_id = session.user.id`).
5. `src/hooks/useStats.ts:37-39`: `select('*', …)` → `select('id', { count: 'exact', head: true })`
   o borrar el hook (no lo importa nadie).

---

## 6. Orden de aplicación y vuelta atrás

1. Desplegar §5.A en STG y comprobar que DMs, chat de iniciativa y admin funcionan con la
   BD actual.
2. Aplicar la migración en el proyecto Supabase de STG (`beshy-whisper-staging`, ref
   `ptrngcpsdyxdgcmkkruu`, ver `docs/PLAN_MVP_MONETIZACION.md`, registro de la fase de
   gate) desde su SQL Editor. Confirmar antes en `.env.local` de STG que
   `NEXT_PUBLIC_SUPABASE_URL` apunta a ese ref y no al de PROD: `CLAUDE.md` y
   `docs/RUNBOOK_STG.md` todavía dicen que STG comparte proyecto con PROD, y si fuera así
   aplicarla en STG sería aplicarla en PROD. PROD solo con aprobación explícita de Carlos
   y con el paso 1 desplegado también allí.
3. Ejecutar §2 y §3. Revisar los `WARNING rls_hardening: ... sigue SIN RLS` y los
   `NOTICE ... no existe, se omite` del resultado.
4. Si después se aplican migraciones pendientes que crean tablas (en PROD:
   `20260909000001-5`, `20260923000001-3`, `20261014000001`), volver a ejecutar esta
   migración: es idempotente y activa RLS en las tablas que ya existan.

Vuelta atrás por síntoma (no restaurar `20250804000011`: reabre `password_hash`):

- Feed sin nombres/avatares: comprobar Q4; si falta una columna que el cliente pide,
  `GRANT SELECT (<columna pública>) ON public.users TO anon, authenticated;`.
- Invitados no pueden publicar: ver el error de PostgREST en la consola del navegador;
  si es la política, `DROP POLICY entries_guest_insert ON public.entries;` y recrearla
  sin la condición que falle (nunca `WITH CHECK (true)`).
- DMs sin tiempo real: es UX, no seguridad; arreglar en cliente (§5.A.1).

---

## 7. Migración posterior (cuando §5.B.1 esté desplegado)

```sql
REVOKE SELECT ON public.users FROM anon, authenticated;
DROP POLICY IF EXISTS users_public_profile_select ON public.users;
-- public_profiles sigue funcionando: corre con los permisos de su dueño.
```

---

## 8. Ajustes de dashboard (Carlos)

- Authentication → Sign In / Providers: desactivar "Allow new users to sign up" y los
  anonymous sign-ins. La app usa NextAuth; GoTrue no debe emitir JWT `authenticated`.
- Advisors → Security Advisor tras aplicar (ver final de §2).
- Storage → bucket `avatars`: revisar Q9; las subidas van por `/api/user/update-photo`
  con service_role, así que anon no necesita INSERT/UPDATE/DELETE en `storage.objects`.
