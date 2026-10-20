# API Reference

Todas las rutas están en `src/app/api/`. Todas requieren session NextAuth excepto donde se indica.

> **Nota (2026-09-09)**: este documento estaba desactualizado ~7 meses y le faltaban por
> completo las rutas de reposts, challenges, initiatives, manifestations, messages (DMs),
> habits/{levels,badges,links,evolution,chart-data}, cron/check-badges, user/settings,
> users/search y generate-pdf. Documentarlas todas es trabajo pendiente fuera del alcance
> de esta sesión (auditoría de monetización); mientras tanto, `find src/app/api -name
> route.ts` es la fuente de verdad real. Si tocas una ruta no listada aquí, añádela en el
> mismo PR — no dejes que la deriva vuelva a crecer.

## Auth

### POST /api/auth/register
Registro con email/password.
- **Auth**: No requerida
- **Schema Zod**: `{ email: string().email().max(255), password: string().min(8).max(128), token: string().min(1), name?: string().max(50) }`
- **Validaciones**: reCAPTCHA v3 (score >= 0.5), email único
- **Respuesta**: `201 { message, user: { id, email, alias, bsy_id } }` | `400/409/500`

### GET /api/auth/check-lockout
Comprueba si una IP+email están bloqueados por intentos fallidos.
- **Auth**: No requerida
- **Params**: query `?email=string`
- **Respuesta**: `200 { locked: boolean, remainingAttempts?, lockoutEnds? }` | `400/500`

### [...nextauth]
Manejado por NextAuth. Providers: Google, Credentials.
- `GET/POST /api/auth/callback/google` — OAuth callback
- `GET /api/auth/providers` — Lista providers
- `GET /api/auth/session` — Sesión actual
- `POST /api/auth/signin/credentials` — Login email/password
- `POST /api/auth/signout` — Logout

## Feed

### GET /api/feed
Obtiene el feed de whispers con paginación.
- **Auth**: Opcional (filtra posts privados si autenticado)
- **Params**: query `?page=number&limit=number&franja=DIA|NOCHE`
- **Respuesta**: `200 { entries: Entry[], hasMore: boolean }` | `500`

## Posts

### POST /api/posts/create
Crea un nuevo whisper.
- **Auth**: Requerida (o guest mode)
- **Schema Zod**: `{ mensaje: string, franja: 'DIA'|'NOCHE', nombre?: string }`
- **Respuesta**: `201 { entry }` | `400/500`

### POST /api/posts/delete
Elimina un whisper del usuario autenticado.
- **Auth**: Requerida (session + ownership)
- **Params**: query `?entryId=uuid`
- **Lógica**: Verifica ownership, elimina likes asociados, luego elimina entry
- **Respuesta**: `200 { message }` | `401/403/404/500`

### PATCH /api/posts/update
Actualiza mensaje o privacidad de un whisper.
- **Auth**: Requerida (session + ownership)
- **Body**: `{ entryId: uuid, mensaje?: string, is_private?: boolean }`
- **Respuesta**: `200 { message, entry }` | `400/401/403/404/500`

## Likes

### POST /api/likes
Toggle like en un whisper.
- **Auth**: Requerida
- **Body**: `{ entryId: uuid }`
- **Lógica**: Si existe like → DELETE. Si no → INSERT. Fire-and-forget: envía notificación push
- **Respuesta**: `200 { message, action: 'liked'|'unliked', likesCount }` | `400/401/500`

### GET /api/likes/status
Comprueba si el usuario ha dado like a un entry.
- **Auth**: Requerida
- **Params**: query `?entryId=uuid`
- **Respuesta**: `200 { liked: boolean, likesCount: number }` | `400/401/500`

### POST /api/likes/direct
Crea un like directamente (sin toggle).
- **Auth**: Requerida
- **Body**: `{ entryId: uuid }`
- **Respuesta**: `200 { success, action, likesCount }` | `400/401/500`

## Objectives

### PATCH /api/objectives
Actualiza estado (done/undone) de un objetivo.
- **Auth**: Requerida
- **Body**: `{ objectiveId: uuid, done: boolean }`
- **Respuesta**: `200 { objective }` | `400/401/500`

### DELETE /api/objectives
Elimina un objetivo.
- **Auth**: Requerida
- **Params**: query `?objectiveId=uuid`
- **Respuesta**: `200 { message }` | `400/401/500`

### POST /api/objectives/batch
Guarda múltiples objetivos para un entry.
- **Auth**: Requerida
- **Body**: `{ entry_id: uuid, objectives: [{ text: string }] }`
- **Respuesta**: `200 { objectives }` | `400/401/500`

## Follows

### POST /api/follows
Toggle follow/unfollow a un usuario.
- **Auth**: Requerida
- **Body**: `{ targetUserId: uuid }`
- **Lógica**: Toggle follow/unfollow. Triggers actualizan contadores. Envía push notification al seguido
- **Respuesta**: `200 { action: 'followed'|'unfollowed' }` | `400/401/500`

### GET /api/follows/status
Comprueba si el usuario sigue a otro.
- **Auth**: Requerida
- **Params**: query `?targetUserId=uuid`
- **Respuesta**: `200 { isFollowing: boolean }` | `400/401/500`

### GET /api/follows/list
Lista seguidores o seguidos de un usuario.
- **Auth**: Requerida
- **Params**: query `?userId=uuid&type=followers|following`
- **Respuesta**: `200 { users: [{ id, alias, bsy_id, name, profile_photo_url }] }` | `400/401/500`

## Habits

### GET /api/habits
Lista hábitos del usuario autenticado.
- **Auth**: Requerida
- **Respuesta**: `200 { habits: Habit[] }` | `401/500`

### POST /api/habits
Crea un nuevo hábito.
- **Auth**: Requerida
- **Schema Zod**: `{ name: string(1-100), description?: string(max 500), frequency: 'daily'|'weekly', target_days_per_week?: number(1-7), color?: string(hex) }`
- **Respuesta**: `201 { habit }` | `400/401/500`

### DELETE /api/habits/[habitId]
Elimina un hábito (cascade elimina sus logs).
- **Auth**: Requerida (session + ownership)
- **Respuesta**: `200 { message }` | `401/403/404/500`

### PATCH /api/habits/[habitId]
Actualiza un hábito existente.
- **Auth**: Requerida (session + ownership)
- **Body**: `{ name?, description?, frequency?, target_days_per_week?, color?, is_active?, sort_order? }`
- **Respuesta**: `200 { habit }` | `400/401/403/404/500`

### POST /api/habits/log
Toggle completado de un hábito para una fecha.
- **Auth**: Requerida
- **Body**: `{ habitId: uuid, date?: string(YYYY-MM-DD) }`
- **Lógica**: Si ya existe log para esa fecha lo elimina, si no lo crea
- **Respuesta**: `200 { action: 'logged'|'unlogged' }` | `400/401/500`

### GET /api/habits/stats
Estadísticas de hábitos del usuario.
- **Auth**: Requerida
- **Params**: query `?habitId=uuid` (opcional)
- **Ventana por plan**: Base 30 días, Plus 12 meses, Pro histórico completo (`STATS_WINDOW_DAYS` en `src/lib/entitlements.ts`). Lo mismo aplica a `GET /api/habits/chart-data`
- **Respuesta**: `200 { stats, windowDays: number|null, windowLimited: boolean }` | `401/500`. Con `windowLimited: true` la UI muestra la línea "Mejora tu plan para ver más" (`PlanWindowNote`)

### POST /api/habits/links/request · POST /api/habits/links/respond
Invitar a un partner de hábito / aceptar o rechazar (`{ linkId, action: 'accept'|'decline' }`).
- **Límite por plan**: Base 1, Plus 3, Pro 10 partners (`HABIT_LINK_LIMITS`). Al invitar o aceptar por encima del límite: `403 { error, upgradeRequired: true }` + `paywall_viewed { feature: 'habit_partners_limit' }`; en Pro, `429` sin `upgradeRequired`. Aceptar también aplica el límite de hábitos activos
- **Cliente**: `useHabitLinks` devuelve `'ok' | 'failed' | 'upgrade'` y expone `upgradeMessage` para `UpgradePrompt`

## Foco

Sesiones de foco con tiempo validado en servidor (el cliente nunca declara minutos). Lógica en `src/lib/focus-sessions.ts`, tabla `focus_sessions`. Gratis en todos los planes. Rate limit `/api/focus` 30/min.

### GET /api/focus/sessions
Sesión abierta (si hay) + historial de 7 días.
- **Auth**: Requerida
- **Respuesta**: `200 { open: FocusSession|null, todayMinutes, dailyCapMinutes: 240, days: { date, minutes }[], sessions: FocusSession[] (máx. 50), serverNow }` | `401/500`

### POST /api/focus/sessions
Empieza una sesión. Solo una abierta a la vez.
- **Auth**: Requerida
- **Body**: `{ kind: 'lectura'|'estudio'|'trabajo'|'creacion'|'otro', plannedMinutes: 1-240 | null (libre), habitId?: uuid|null }` (strict). `habitId` debe ser un hábito propio, activo y de tipo tiempo
- **Respuesta**: `201 { session, serverNow }` | `400` (incl. hábito inválido) | `401` | `409 { error, open }` (ya hay una en curso) | `500`

### PATCH /api/focus/sessions/[id]
Cambia el estado de una sesión propia.
- **Auth**: Requerida (session + ownership: 403 si es de otro)
- **Body** (discriminado por `action`, strict): `pause` · `resume` · `abandon` · `finish { note?: string ≤280 }` · `note { note }` (solo en sesiones terminadas)
- **Minutos válidos** al terminar: `min(tiempo activo sin pausas, planificado + 5 min de gracia | 180 si es libre, lo que quede del tope diario de 240)`. Abandonar deja 0 (no se pierde nada más)
- **Eventos**: `finish` correcto → `focus_session_finished { kind, minutes }`
- **Respuesta**: `200 { session, serverNow }` | `400/401/403/404/409/500`

## Sapos

"Cómete el sapo": cada día nombras la tarea que más evitas y un primer paso de 2 minutos. Lógica en `src/lib/frogs.ts` + `src/lib/frogs-store.ts`, schemas en `src/lib/schemas/frogs.ts`, helpers de ruta en `src/app/api/frogs/frog-route-helpers.ts`. Rate limit `/api/frogs` 60/min.

Planes (`FROG_FEATURE_MIN_PLAN`): 1 sapo al día y primer paso gratis siempre; **Plus**: ramificación en pasos, plantillas por bloqueo, recordatorio matinal e historial; **Pro**: compartir con un partner y revisión semanal. Una función bloqueada responde `403 { error, upgradeRequired: true }` + `paywall_viewed`.

Bloqueos (`barrier`): `sin_inicio`, `enorme`, `miedo`, `aburrido`, `depende`.

### GET /api/frogs
- **Respuesta**: `200 { today: Frog|null, tomorrow: Frog|null, features }` | `401/500`

### POST /api/frogs
- **Body**: `{ title: 1-120, firstStep: 1-140, barrier?: Barrier|null, forDate?: 'today'|'tomorrow' }`
- **Eventos**: `frog_created { barrier, forDate }`
- **Respuesta**: `201 { frog }` | `400/401` | `409` (ya hay sapo ese día) | `500`

### PATCH /api/frogs/[frogId]
- **Auth**: session + ownership (404 si no es tuyo)
- **Body** (al menos un campo): `{ title?, firstStep?, barrier?, action?: 'first_step_done'|'undo_first_step'|'done'|'reopen', feeling?: string ≤200|null }`. `feeling` solo con el sapo hecho
- **Eventos**: `first_step_done` → `frog_first_step`; `done` → `frog_eaten` (ambos con `{ barrier }`)
- **Respuesta**: `200 { frog }` | `400/401/404` | `409` (acción no aplicable) | `500`

### DELETE /api/frogs/[frogId]
- **Respuesta**: `200 { success: true }` | `400/401/404/500`

### POST /api/frogs/[frogId]/steps · PATCH/DELETE /api/frogs/[frogId]/steps/[stepId] (Plus)
Árbol de pasos. POST `{ parentId: uuid|null, texts: string[1-8] }`; PATCH `{ text?, done? }` (marcar `done` y borrar pasos es gratis; crear y editar texto es Plus).
- **Límites**: 3 niveles, 30 pasos por sapo (400)
- **Respuesta**: `201/200 { frog }` | `400/401/403/404/500`

### GET /api/frogs/templates?barrier= (Plus) · GET /api/frogs/history?before=&limit= (Plus) · GET /api/frogs/review (Pro)
- **Respuesta**: `{ templates }` · `{ frogs, nextBefore }` (páginas de 20) · `{ review, isSunday }`

### GET/PUT /api/frogs/reminder
Recordatorio matinal. PUT `{ enabled: boolean, time: 'HH:MM' entre 05:00 y 12:59 }`; activar requiere Plus, desactivar siempre se permite. Push `frog_nudge`.

### GET/POST/PATCH/DELETE /api/frogs/share (Pro para invitar)
Compartir el sapo con un partner de hábito (solo se ve el estado salvo `sharesContent`). POST `{ partnerId }` (403 si no es partner, 409 si ya compartes); PATCH `{ action?: 'accept', sharesContent?: boolean }`; DELETE termina el compartido.

## User

### GET /api/user/today-posts
Comprueba si el usuario ha publicado hoy (día y noche).
- **Auth**: Requerida
- **Respuesta**: `200 { hasDayPost: boolean, hasNightPost: boolean, dayPost?, nightPost? }`

### GET /api/user/streak
Obtiene información de racha del usuario.
- **Auth**: Requerida
- **Respuesta**: `200 { currentStreak, longestStreak, lastPostedAt, totalPosts }`

### PUT /api/user/update-name
Actualiza el nombre de display del usuario.
- **Auth**: Requerida
- **Body**: `{ name: string (1-50 chars) }`
- **Validación**: Cooldown de 14 días entre cambios (vía RPC `can_update_name`)
- **Respuesta**: `200 { message, name }` | `400/401/429/500`

### GET /api/user/name-status
Comprueba si el usuario necesita configurar su nombre.
- **Auth**: Requerida
- **Respuesta**: `200 { needsNameInput: boolean, name?, bsy_id? }`

### GET /api/user/available-bsy-ids
Lista BSY IDs disponibles (debug/admin).
- **Auth**: Requerida
- **Respuesta**: `200 { availableIds: string[] }`

### POST /api/user/update-photo
Sube o actualiza la foto de perfil.
- **Auth**: Requerida
- **Body**: `FormData` con campo `photo` (archivo imagen)
- **Validaciones**: tamaño ≤512KB, MIME type (jpeg/png/webp), magic bytes server-side
- **Lógica**: Sube a Supabase Storage `avatars/{userId}.webp` (upsert). Actualiza `users.profile_photo_url` con URL pública + `?v={timestamp}` para cache bust
- **Respuesta**: `200 { profile_photo_url }` | `400/401/500`

### DELETE /api/user/delete-photo
Elimina la foto de perfil.
- **Auth**: Requerida
- **Lógica**: Borra archivo de Storage, pone `profile_photo_url = NULL`
- **Respuesta**: `200 { message }` | `401/500`

### POST /api/user/update-bio
Actualiza la mini bio del usuario.
- **Auth**: Requerida
- **Schema Zod**: `{ bio: string().max(160).trim() }`
- **Respuesta**: `200 { bio }` | `400/401/500`

### GET /api/user/notification-preferences
Obtiene las preferencias de notificación del usuario.
- **Auth**: Requerida
- **Respuesta**: `200 { preferences: Record<NotificationType, boolean> }` | `401/500`
- **Nota**: Retorna `{}` si el usuario no ha personalizado preferencias (todas habilitadas por defecto)

### PUT /api/user/notification-preferences
Actualiza las preferencias de notificación del usuario.
- **Auth**: Requerida
- **Schema Zod**: `{ preferences: Record<NotificationType, boolean> }`
- **Lógica**: Mergea con preferencias existentes, elimina claves `true` (representación sparse), guarda `null` si todo habilitado
- **Respuesta**: `200 { preferences }` | `400/401/500`
- **Tipos disponibles** (19, fuente: `NOTIFICATION_TYPES` en `src/types/notification-preferences.ts`): `like`, `repost`, `follow`, `follow_post`, `chat`, `dm`, `reminder_daily`, `reminder_habit`, `frog_nudge`, `initiative_reminder`, `initiative_weekly`, `initiative_streak`, `initiative_checkin`, `habit_milestone`, `habit_link_request`, `habit_link_response`, `habit_link_completion`, `billing_trial`, `billing_renewal`. Los dos `billing_*` se envían siempre (aviso legal)

### GET /api/user/plan
Estado del plan propio para la tarjeta del perfil. Sin input.
- **Auth**: Requerida
- **Respuesta**: `200 { planCode: 'free'|'plus'|'pro', isFounder, status, trialEnd, currentPeriodEnd, cancelAtPeriodEnd, hasStripeCustomer }` (`Cache-Control: no-store`, nunca ids de Stripe) | `401/500`

### GET /api/user/export?format=json
Descarga de todos tus datos (gratis en todos los planes). Lógica en `src/lib/data-export.ts`.
- **Auth**: Requerida (solo los datos del usuario de la sesión)
- **Contenido**: whispers, objetivos, hábitos y registros, insignias, partners, manifestaciones, likes, reposts, follows, iniciativas y check-ins, retos, DMs enviados, foco, sapos y pasos, preguntas guiadas, bloqueos. Sin hashes, ids de proveedores externos ni IPs. Las secciones que fallan se listan en `unavailableSections`
- **Límites**: 1 export por minuto y usuario (`429` + `Retry-After`) y rate limit de IP `/api/user/export` 2/min
- **Eventos**: `data_exported { format }`
- **Respuesta**: `200` JSON como adjunto (`Content-Disposition: attachment; filename="beshy-whisper-datos-YYYY-MM-DD.json"`) | `400/401/429/500`

### GET/PUT /api/user/guided-questions (Pro)
Preguntas propias del modo guiado, por franja.
- **GET**: `200 { questions, canEdit }` (fuera de Pro, `questions` vacío y `canEdit: false`)
- **PUT**: `{ franja: 'DIA'|'NOCHE', questions: { prompt: 1-120 (una línea), lines: 1-3 }[] (máx. 5) }` → `200 { franja, questions }`. Sin Pro: `403 { error, upgradeRequired: true }` + `paywall_viewed { feature: 'custom_guided_questions' }`
- **Respuesta**: `400/401/403/500` en errores

### GET /api/user/account · DELETE /api/user/account
Borrado de cuenta (requisito de tiendas). Lógica en `src/lib/account-deletion.ts`.
- **GET**: `200 { requiresPassword: boolean }`
- **DELETE**: `{ confirmation: 'ELIMINAR', password?: string }` (contraseña obligatoria en cuentas con credenciales; usa el lockout de login). `204` si se borra (o ya no existe) | `400/401` | `403` (contraseña incorrecta) | `429/500`
- **Rate limit**: 5/min

## Initiatives

### GET /api/initiatives?joined=&page=&limit=
Lista paginada (máx. 50 por página).

### POST /api/initiatives (Pro)
Crea una iniciativa desde la app.
- **Auth**: Pro o admin. Sin Pro: `403 { error, upgradeRequired: true }` + `paywall_viewed { feature: 'initiative_create' }`
- **Body**: `{ name: 1-100, description: 1-500, icon?, color?, category?, trackingType?: 'binary'|'quantity'|'timer', targetValue?, unit? (obligatorios si no es binary), startDate: YYYY-MM-DD, endDate?, maxParticipants?, reminderTime?: HH:MM }`
- **Límites (no admin)**: máx. 3 iniciativas activas creadas (`403 { error, limitReached: true }`, sin upgrade porque Pro es el techo) y 20 participantes (400 si se pide más o ilimitado)
- **Respuesta**: `201 { initiative }` | `400/401/403/500`

### PATCH/DELETE /api/initiatives/[initiativeId]
Solo el creador o un admin (403 si no). Otras subrutas: `join`, `leave`, `checkin`, `progress`, `participants`, `messages`.

## Notifications

### POST /api/notifications/register
Registra un push token para el usuario.
- **Auth**: Requerida
- **Schema Zod**: `{ endpoint: string().url(), p256dh: string().min(1), auth: string().min(1) }`
- **Respuesta**: `200 { message }` | `400/401/500`

### POST /api/notifications/send
Envía push notification a un usuario.
- **Auth**: Bearer token (`INTERNAL_API_KEY`)
- **Body**: `{ userId: uuid, title: string, body: string, data?: object }`
- **Respuesta**: `200 { success }` | `400/401/404/500`

### POST /api/notifications/send-like
Envía notificación de like.
- **Auth**: Interna (llamada desde `/api/likes`)
- **Body**: `{ likerName: string, likerBsyId: string, entryId: uuid, entryOwnerId: uuid }`
- **Respuesta**: `200 { success }` | `400/500`

### GET /api/notifications/cron-reminders
Procesa recordatorios programados (mañana, tarde, noche).
- **Auth**: Bearer token (`CRON_SECRET`)
- **Lógica**: Determina franja horaria, busca usuarios sin post, envía push
- **Respuesta**: `200 { processed, sent, errors }`

### GET /api/notifications/status
Estado de notificaciones del usuario.
- **Auth**: Requerida
- **Respuesta**: `200 { hasToken: boolean, permission: string }`

### POST /api/notifications/test-push
Envía notificación de prueba.
- **Auth**: Requerida
- **Respuesta**: `200 { success }` | `500`

## Webhooks

### POST /api/webhooks/like-notification
Webhook para notificaciones de likes (legacy).
- **Auth**: `WEBHOOK_SECRET` en body (comparación con `timingSafeEqual`)
- **Body**: `{ record: { user_id, type, title, body, data }, secret: string }`
- **Respuesta**: `200 { success }` | `401/500`

## Image Generation

### POST /api/generate-image
Genera imagen/PDF de un whisper.
- **Auth**: Requerida
- **Body**: `{ type: 'bubble'|'sticker'|'story', nombre, mensaje, fecha, franja, objectives?, display_name?, display_id? }`
- **Lógica**: Puppeteer renderiza HTML template → screenshot → base64
- **Respuesta**: `200 { image: base64string }` | `400/401/500`

## Moderación (denuncias y bloqueos)

Requerido por App Store 1.2 / Google Play (UGC). Lógica en `src/lib/user-safety.ts`, schemas en `src/lib/schemas/user-safety.ts`, tablas `user_reports` / `user_blocks` y columna `entries.hidden_at` (migración `20261020000001_user_safety.sql`). No se envía ningún push.

### POST /api/reports
Denuncia a un usuario o un whisper suyo.
- **Auth**: Requerida (el denunciante es siempre el de la sesión)
- **Body**: `{ targetUserId: uuid, entryId?: uuid, reason: 'spam'|'acoso'|'contenido_inapropiado'|'suplantacion'|'otro', details?: string (≤500) }`
- **Reglas**: no a uno mismo (400); `entryId` debe ser del `targetUserId` (400); máx. 20 denuncias por usuario cada 24 h (429)
- **Respuesta**: `201 { id }` | `400/401/404/429/500`

### GET /api/blocks
Ids para filtrar en cliente (hook `useBlockedUsers`).
- **Auth**: Requerida
- **Respuesta**: `200 { blocked: string[], blockedBy: string[] }` (solo ids, `Cache-Control: private, no-store`)

### POST /api/blocks
Bloquea a un usuario. Elimina el follow en ambos sentidos (y con ello el DM).
- **Auth**: Requerida
- **Body**: `{ targetUserId: uuid }`
- **Respuesta**: `201 { blocked: true }` | `400` (a uno mismo) | `401/404/500`

### DELETE /api/blocks/[userId]
Desbloquea (solo bloqueos creados por el usuario de la sesión). No restaura follows.
- **Auth**: Requerida
- **Respuesta**: `200 { blocked: false }` | `400/401/500`

### GET /api/admin/reports?status=open|reviewed|actioned
Cola de denuncias (máx. 100, más recientes primero) con alias del denunciante/denunciado y texto del whisper.
- **Auth**: Admin (403 si no)
- **Respuesta**: `200 { reports: AdminReport[] }`

### PATCH /api/admin/reports
Revisa una denuncia; `hideEntry: true` fija `entries.hidden_at` y deja la denuncia en `actioned`.
- **Auth**: Admin
- **Body**: `{ reportId: uuid, status: 'reviewed'|'actioned', hideEntry?: boolean }`
- **Respuesta**: `200 { ok: true }` | `400/401/403/404/500`

**Efectos en rutas existentes**: bloqueo en cualquier sentido → `POST /api/messages/start` y `GET/POST /api/messages/[conversationId]` responden 403, `GET /api/messages/conversations` oculta la conversación, `GET /api/users/search` excluye al usuario. Los whispers con `hidden_at` dejan de ser legibles con la anon key (política `entries_select_public`).
