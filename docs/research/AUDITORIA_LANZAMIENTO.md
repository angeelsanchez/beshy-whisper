# Auditoría de lanzamiento — BESHY Whisper (STG, 2026-10-14, solo lectura)

Estado base: `tsc` sin errores en código de app (10 errores solo en tests: `auth.callbacks.test.ts`, `schedule-reminders` test, `objectives/today.test.ts`). Vitest `src/lib` + `billing` + `webhooks`: 34 ficheros / 490 tests OK. Hubo cambios en vivo durante la auditoría (generate-image, initiatives POST, checkout con `consent_collection`, migración `default_post_privacy`); los doy por incorporados.

## P0 (bloquean cobrar / lanzar)

| # | Dónde | Problema | Arreglo |
|---|---|---|---|
| P0-1 | `supabase/migrations/20250804000011_reenable_rls_with_service_role.sql:49-56,62-71,91-125`; `src/lib/supabase.ts` | La anon key es pública (bundle) y las políticas RLS son `USING (true)`: cualquiera puede `SELECT` de `users` (email, `password_hash`, `reset_token`, `role`), `UPDATE users` (poner `role='admin'`, cambiar `password_hash` = toma de cuenta), leer `push_tokens` (endpoint+claves), borrar/editar `entries`, `likes`, `objectives`. Además `WhisperForm.tsx:508` inserta entradas de invitado directamente con anon (sin rate limit ni validación). Mismo problema en PROD. | Migración: `DROP` de las políticas permisivas de `users`, `push_tokens`, `notifications`, `objectives`; `REVOKE ALL ON ... FROM anon, authenticated`; dejar anon solo `SELECT` en `entries` públicas/`likes`/`reposts` (lo que usan `PostContext`, `Feed`) y mover escrituras de invitado a una ruta `/api/posts/guest` con Zod + rate limit. Verificar antes con `get_advisors` / `SELECT relname, relrowsecurity FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r'`. |
| P0-2 | Migraciones `20260909000002..5`, `20260923000003` (y `habit_levels`, `habit_links`, `entry_habit_snapshots`) | Tablas creadas sin `ENABLE ROW LEVEL SECURITY` ("No RLS", `…000005:92`). Con los grants por defecto de Supabase, anon puede leer/escribir `subscriptions` (auto-concederse Pro: `upsert {plan_code:'pro',status:'active'}`), `app_config` (founders_cap), `founders`, `affiliates` (emails), `affiliate_commissions`, `stripe_events` (envenenar idempotencia). `docs/SECURITY.md:46` dice que solo `quotes` carece de RLS: falso. | `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` sin políticas (service_role las salta) en las 19 tablas; `REVOKE ALL ... FROM anon, authenticated`. Probarlo con la anon key desde curl antes y después. |
| P0-3 | `src/middleware.ts:44-46` + nginx `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for` | `getClientIp` toma la PRIMERA entrada de XFF (la manda el cliente). Un `X-Forwarded-For: <aleatorio>` evita todo rate limit; `auth.ts:62` usa la misma IP para el lockout de login. | Usar `x-real-ip` (nginx lo fija a `$remote_addr`) o la última entrada de XFF. Mismo cambio en `auth.ts`/`auth-lockout.ts`. |
| P0-4 | `src/app/api/notifications/send-like/route.ts` (sin sesión ni secreto; sin callers en `src`) | Cualquiera, con dos UUID públicos, envía push "X le dio like a tu whisper" a cualquier usuario (spam/suplantación). Usa `sendPushToUser` (salta preferencias). | Borrar la ruta (código muerto). |
| P0-5 | `src/app/api/webhooks/stripe/route.ts:154-215` + `middleware.ts` `/api/webhooks`: 10 req/min | Un solo checkout genera ~6-8 eventos en 1 s: con 2 compras simultáneas Stripe recibe 429 y los desbloqueos se retrasan minutos. | Excluir `/api/webhooks/stripe` del limitador (la firma es la autenticación) o subir a ≥300/min. |
| P0-6 | `webhooks/stripe/route.ts:37-56,81-90,128-140` | Los handlers solo hacen `logger.error` si falla el upsert/update y devuelven 200: el evento se marca procesado y Stripe NO reintenta → cliente que pagó se queda en Base para siempre. Igual si `resolvePlanCode` devuelve null (`:26-31`). | Lanzar excepción (devuelve 500, Stripe reintenta) en cualquier error de DB y cuando el plan no se resuelve; test para ambos casos. |
| P0-7 | `webhooks/stripe/route.ts:72-79,99-140` | Sin control de orden: un `subscription.updated(active)` viejo reintentado tras `subscription.deleted` resucita la suscripción cancelada (Pro gratis); un `invoice.payment_failed` tardío deja `past_due` tras pagar. | En cada handler, re-leer el estado real con `stripe.subscriptions.retrieve(id)` y escribir ese snapshot (o guardar `event.created` y descartar eventos más viejos que `subscriptions.updated_at`). |
| P0-8 | `src/app/legal/*/page.tsx`, `components/legal/DraftBanner.tsx`; `components/pricing/FoundersBanner.tsx:9` | Legal en borrador con `[PENDIENTE]` (NIF, domicilio, email, región Supabase). Privacidad promete "eliminar tu cuenta y tus datos desde tu perfil" pero NO existe endpoint ni UI de borrado de cuenta (RGPD art.17; además habría que cancelar la sub de Stripe). El banner de fundadores muestra siempre "quedan 25 de 25" (`FOUNDERS_CLAIMED_PLACEHOLDER = 0`, `pricing.ts:73`): afirmación falsa. | Rellenar legal y quitar banner tras revisión; crear `DELETE /api/user/account` (cancela Stripe, borra storage `avatars`, cascade); leer `founders_cap` y `count(founders)` de DB en `/precios`. |
| P0-9 | `docs`/Stripe | `consent_collection.terms_of_service='required'` exige URL de Términos en el dashboard Stripe (Public details) o el checkout falla 500. Facturación: `automatic_tax` off (ya documentado). Consentimiento solo queda en la sesión de Stripe. | Configurar URL en Stripe test y live; decidir Tax/Managed Payments con el gestor; probar el checkout real en navegador. |

## P1 (antes del lanzamiento público)

| # | Dónde | Problema | Arreglo |
|---|---|---|---|
| P1-1 | `webhooks/stripe:142-152,177-213` | Dedup no atómico (select → proceso → insert). | `insert` primero con PK; si `23505` → duplicado; si el handler falla, `delete` de la fila. |
| P1-2 | `webhooks/stripe:99-111`, `referrals.ts:179-199` | `invoice.paid` antes que `checkout.session.completed` ⇒ `getReferralBySubscription` null ⇒ comisión de la 1ª factura perdida y evento marcado procesado. | Fallback por `subscription.metadata.user_id` → `referrals.referred_user_id`, o lanzar para reintento si el sub tiene `ref_code` y aún no hay referral. |
| P1-3 | `webhooks/stripe:10-19` | `unpaid`→`past_due` conserva Pro indefinidamente; `incomplete` sobrescribe un trial propio con `none`. | `unpaid`→`canceled`; no sobrescribir si `status==='incomplete'`. |
| P1-4 | `checkout/route.ts:94-102` | `customer_email` en cada checkout crea un Customer nuevo (reintentos/resuscripción ⇒ duplicados; portal usa el último). Dos pestañas simultáneas superan el guard 409 y generan 2 suscripciones en paralelo (cobro doble; el `upsert onConflict user_id` pierde la primera). | Reusar `customer: stripe_customer_id` si existe; en `handleCheckoutCompleted` si ya hay otra `stripe_subscription_id` viva distinta, cancelar la nueva/antigua y alertar. |
| P1-5 | `webhooks/stripe:72-79` | Subs sin `metadata.user_id` (creadas desde dashboard o por portal con otro flujo) se descartan. | Fallback: buscar por `stripe_customer_id` en `subscriptions`. |
| P1-6 | Gating (ver tabla) | Niveles/partner, estadísticas completas, On This Day, join ilimitado, reactivación de hábitos/manifestaciones y timer NO están restringidos en servidor. `/precios` vende lo que no se hace cumplir. | Ver tabla; mínimo: gatear `PATCH isActive:true` y `status:'active'`, y retirar de `/precios` lo no implementado. |
| P1-7 | `components/pricing/CheckoutStatusBanner.tsx:23-28` | Refresca el JWT una sola vez nada más volver de Stripe; si el webhook tarda, `session.user.plan` sigue `free` hasta el relogin (el JWT solo se refresca en login/`update`; no hay refresh a los 15 min como asume el plan QA 2.8). | Reintentar `update({refreshEntitlements:true})` cada 2 s ×5. |
| P1-8 | `PlanCta.tsx:92`, `checkout:CHECKOUT_SUBMIT_NOTICE` | Usuario en trial/referral (plan≠free, sin customer) ve "Gestionar suscripción" ⇒ portal 404. El texto dice "cancelar desde tu perfil" pero el perfil no enlaza a billing y un usuario `canceled` (plan free) no ve el portal ni sus facturas. | Mostrar portal solo con `stripe_customer_id`; añadir enlace en perfil; cambiar copy. |
| P1-9 | Crontab de `beshy` | Solo existe `cron-reminders` (:4000/PROD). `cron/check-badges` e `initiatives/cron-stats` no están programados en ningún entorno; STG no tiene ninguno. El `CRON_SECRET` de PROD está en claro en el crontab (ya listado en plan QA 6.8; no lo reproduzco aquí). `vercel.json` es irrelevante en PM2. | Programar los 3 en STG (`:4001`) y PROD; leer secreto de fichero 600. |
| P1-10 | `src/app/api/generate-image/route.ts` | Sigue sin exigir sesión (invitados permitidos) y el límite es el por defecto (60/min/IP) en una ruta que lanza Chromium; con P0-3 es trivial agotar CPU/RAM (PM2 `max_memory_restart: 512M`). | Límite propio (p. ej. 5/min como `generate-pdf`), cola/semáforo de 1-2 navegadores. |
| P1-11 | `scripts/backup-pg.js:5-45`, `docs` | `backup:pg` busca `pg_dump` de Windows y conecta a `db.<ref>.supabase.co` (IPv6-only; el host no tiene IPv6); `pg_dump` del host es 15 y el servidor es 17. El backup no funciona aquí. | Usar el pooler (`aws-0-eu-central-1.pooler...`) y contenedor `postgres:17`, como se hizo para clonar STG; probar la restauración. |
| P1-12 | `auth.ts:15-33` | `generateBeshyId` lee TODOS los usuarios y calcula max+1: condición de carrera en altas simultáneas (UNIQUE ⇒ el login falla) y O(n). | Secuencia Postgres/RPC. |
| P1-13 | `playwright.config.ts:3,40`, `e2e/` | `baseURL` fija a `localhost:4000` + `webServer: pnpm dev` (puerto de PROD); no hay specs de billing/precios/gating. No se puede apuntar a STG sin editar. | `BASE_URL` por env, sin `webServer` para STG; añadir specs checkout/portal/403 free. |
| P1-14 | `admin/config` + `entitlements.ts` | `trial_days` de `app_config` se ignora (se usa la constante `TRIAL_DAYS` en `posts/create:164`); el panel admin engaña. `trial_expired` nunca se emite. | Leer `trial_days` de `app_config`; job que marque trials vencidos y emita evento. |
| P1-15 | `/api/notifications/send`, `webhooks/like-notification` | Usan `sendPushToUser` (regla del proyecto exige `sendPushToUserIfEnabled`), sin Zod en like-notification. | Cambiar y añadir schema. |

## P2

- `middleware.ts`: `/api/billing/*` cae en el límite por defecto (60/min); poner 10/min. Mapa en memoria por proceso (vale con 1 instancia PM2).
- `next.config.ts:70-83` CSP: `script-src 'unsafe-inline' 'unsafe-eval'`; falta `frame-ancestors`/`object-src 'none'`. Stripe NO necesita CSP mientras se use redirect de Checkout/Portal (no hay Stripe.js; el plan QA 6.4 pide `js.stripe.com` sin necesidad). reCAPTCHA sí está permitido. HSTS presente (sin `preload`).
- `health/route.ts`: público y expone `memory`/`uptime`; no comprueba Supabase. Devolver `{status}` y hacer un `select 1`.
- `cron/check-badges:16` y `internal/rate-limit:15` comparan secretos con `!==`; `internal/rate-limit` es código muerto sin Zod: borrar (y `redis.ts` si no se usa). `notifications/test-push` selecciona `*` de `push_tokens`.
- JWT 30 días: `role` y `plan` quedan obsoletos (admin degradado conserva rol). Reducir `maxAge` o revalidar rol en rutas admin.
- `auth.ts` Google `signIn`: no comprueba `email_verified` antes de enlazar por email.
- `public/sw.js:1` `CACHE_NAME='beshy-v4'` manual, no ligado al build.
- `getEntitlements` hace 3 queries por llamada, sin caché (`entitlements.ts:34-81`).
- `console.error` en `supabase.ts:7`, `supabase-admin.ts:9`, `layout.tsx:155` (regla del proyecto).
- Checkout: `request.json()` sin try/catch ⇒ 500 con JSON inválido (`checkout:49`); no se guarda evidencia del consentimiento.
- `charge.dispute.created` y `customer.subscription.trial_will_end` sin manejar (clawback en disputas).
- `docs/DATABASE.md` sin columnas `users.role`, `entries.mood`, etc. 41 rutas sin `__tests__` (lista abajo).
- Sentry: replay con `maskAllText` y `blockAllMedia` (bien); `environment` ya viene de `NEXT_PUBLIC_APP_ENV`. Verificar `NEXT_PUBLIC_BASE_URL` en `.env.local` de STG: si falta, `success_url`/`return_url` y el texto legal del checkout apuntan a `whisper.beshy.es` (PROD) (`constants.ts:6`). No pude leer `.env.local` (acceso denegado).
- Lo que está bien: firma (`constructEvent` con body crudo), 503 sin config, deducción de plan por precio, no se concede plan si el precio es desconocido, `client_reference_id` + metadata, ownership/Zod/401 en rutas de usuario, rutas admin con `role`, crons con `safeCompare` (salvo los dos citados), sin `supabaseAdmin` en código cliente, sin `any` en app, "gratis para siempre" solo se refiere al plan Base (coherente), PM2 con `max_memory_restart`.

## Tabla de gating server-side (feature → plan → rutas → ¿gateada?)

| Feature | Plan | Ruta(s) | Gateada |
|---|---|---|---|
| Hábitos >3 activos | Plus+ | `POST /api/habits` | Sí al crear; NO al reactivar (`PATCH /api/habits/[id]` con `isActive:true`, sin `entitlements`) |
| Niveles de hábito + partner | Plus+ | `habits/[id]/levels`, `advance-level`, `decrease-level`, `habits/links/*` | NO |
| Estadísticas completas / gráficas / evolución | Plus+ | `habits/stats`, `habits/chart-data`, `habits/[id]/evolution`, `useStats`/`useActivityData` (anon directo) | NO (y no hay límite de 30 días) |
| On This Day / relectura completa | Plus+ | `useOnThisDay` (cliente → Supabase anon); no hay ruta | NO (no existe ruta que gatear) |
| Manifestaciones >1 | Plus+ | `POST /api/manifestations` | Sí al crear; NO al reactivar (`PATCH manifestations/[id]` con `status:'active'`) |
| Timer de foco | Plus+ | `FloatingTimer.tsx` (solo cliente); hábitos `tracking_type:'timer'` en `habits` | NO (feature existe, sin gate) |
| Export imagen sin marca | Plus+ | `POST /api/generate-image` (`showWatermark` por `requireMinPlan('plus')`) | Sí (nuevo); ruta abierta a invitados |
| Export PDF | Plus+ | `POST /api/generate-pdf` | Sí (403 + `paywall_viewed`) |
| Unirse a iniciativas (Base: 1) | Base | `initiatives/[id]/join` | NO (sin límite) |
| Crear iniciativas | Pro | `POST /api/initiatives` (`requireMinPlan('pro')` o admin) | Sí (nuevo) |
| Crear retos | admin | `POST /api/challenges` | Solo admin (no se vende a Pro) |
| Resumen semanal | Plus+ | — | La feature NO existe |
| Informe mensual narrativo | Pro | — | La feature NO existe |

Consecuencia: `src/lib/pricing.ts:41-60` anuncia cinco cosas que el servidor no concede o no existen (niveles/partner, stats completas, On This Day, resumen semanal, informe mensual). Riesgo de publicidad engañosa: retirarlas de la lista o implementarlas antes de cobrar.

## Schema drift (estático; no consulté la DB)

Sin migración en `supabase/migrations` pero usadas en `src` (probablemente existen en el dump de PROD clonado a STG; capturarlas para que la DB sea reproducible). Todo idempotente y aditivo:

```sql
-- usado por api/user/settings (ya hay migración 20261014000001; aplicar en STG y PROD)
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS default_post_privacy TEXT NOT NULL DEFAULT 'public'
  CHECK (default_post_privacy IN ('public','private'));

-- sin migración ni mención en docs/DATABASE.md
ALTER TABLE public.users   ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';
ALTER TABLE public.users   ADD COLUMN IF NOT EXISTS notification_preferences JSONB;
ALTER TABLE public.users   ADD COLUMN IF NOT EXISTS reminder_slot TEXT;            -- migración 20260923000002 (STG sí; PROD no)
ALTER TABLE public.entries ADD COLUMN IF NOT EXISTS mood TEXT;                     -- posts/create, feed, memory-line
ALTER TABLE public.entries ADD COLUMN IF NOT EXISTS is_private BOOLEAN DEFAULT false;
ALTER TABLE public.entries ADD COLUMN IF NOT EXISTS edited BOOLEAN DEFAULT false;
```

Tablas/funciones usadas sin migración de creación: `users`, `entries`, `likes`, `follows` (solo RLS), `objectives`, `push_tokens`, `initiative_messages`, y las RPC `add_like`, `check_like_status`, `get_likes_count`, `can_update_name`. Ejecutar `pg_dump --schema-only` de STG y versionarlo como `…_baseline.sql`. Pendiente de aplicar en PROD: `20260909000001-5`, `20260923000001-3`, `20261014000001`.

Migración nueva recomendada (P0-1/P0-2), ejemplo:

```sql
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['plans','subscriptions','app_config','founders','stripe_events','product_events',
    'affiliates','referral_codes','referrals','referral_rewards','affiliate_commissions','affiliate_payouts',
    'habit_levels','habit_links','habit_badges','entry_habit_snapshots','reposts','challenges','challenge_entries']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
  END LOOP;
END $$;
-- users / push_tokens / notifications: eliminar políticas *_select/_insert/_update USING (true)
-- y revocar a anon; exponer a anon solo columnas públicas vía vista o ruta API.
```

## Operaciones

- Crons: `notifications/cron-reminders` (GET, `Authorization: Bearer CRON_SECRET`, cada 15 min), `cron/check-badges` (POST, Bearer, `!==`), `initiatives/cron-stats` (Bearer), `notifications/schedule-reminders` (Bearer). Auth correcta salvo `check-badges`. Programado: solo el primero y solo en PROD.
- Health: `/api/health` OK pero superficial (ver P2). PM2 STG: 1 proceso, 512 MB. Sentry: client/server/edge configurados, DSN por env, `beforeSend` redacta cabeceras.
- E2E: 11 specs (auth, create/duplicate whisper, feed, follow, guest, habits, notifications, profile, register); ninguno cubre billing; no apuntable a STG (P1-13). Hay `.github` y `.husky`; no verifiqué workflows.
- Service worker `beshy-v4`: navegación network-first, estáticos cache-first; subir versión manualmente en cada despliegue con cambio de assets sin hash.

## Rutas sin `__tests__` (41)

challenges, challenges/active, challenges/participate, cron/check-badges, generate-image, habits/[habitId]/{advance-level,badge-progress,decrease-level,evolution,levels}, habits/{badges,chart-data,links,links/[linkId],links/request,links/respond}, health, initiatives/[id]/{checkin,join,leave,messages,participants,progress}, initiatives/cron-stats, internal/rate-limit, likes/{direct,status}, notifications/{send,send-like,status,test-push,tokens-status}, user/{available-bsy-ids,delete-photo,name-status,settings,today-posts,update-bio,update-photo}, users/search, webhooks/like-notification. (`objectives/today` tiene test en `objectives/__tests__/today.test.ts`.) Prioridad: `generate-image`, `check-badges`, `user/settings`, `initiatives/*/join`, `challenges/*`.
