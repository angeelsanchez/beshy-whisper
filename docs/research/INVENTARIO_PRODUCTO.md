# Inventario de producto — BESHY Whisper (rama `feature/launch-readiness`, 2026-10-19)

Revisión de solo lectura del código real (no de la documentación). Gating = lo que aplica el servidor (`src/lib/entitlements.ts` + rutas). Base = `free`. Un usuario en trial de 14 días o fundador cuenta como **Pro** (`activateUserIfNeeded`); referidos suben Base a **Plus** un mes por amigo activado.

## 1. Tabla de features

Madurez: S = sólida, B = básica, M = a medias, X = código muerto. Todas las filas son "Base = Plus = Pro" salvo que se indique.

| Feature | Pantallas | Rutas API | Tablas | Gating | Mad. | Notas |
|---|---|---|---|---|---|---|
| Whispers día/noche | `/create`, `WhisperForm.tsx` | `posts/create,update,delete` | `entries`, `objectives`, `entry_habit_snapshots` | Ninguno | S | Máx. 300 car. (`MAX_WHISPER_LENGTH`), 1 por franja/día, humor (8), privado por defecto configurable (`users.default_post_privacy`). Objetivos del día (≤15) solo en DIA; snapshot de hábitos solo en NOCHE. |
| Modo guiado | `WhisperForm` | (compone texto en cliente) | — | Ninguno | B | 3 preguntas DIA y 2 NOCHE fijas en `lib/guided-entry.ts`, preferencia en localStorage. 25 prompts (`data/writing-prompts.ts`) y 51 citas (`data/quotes.ts`). Sin preguntas personalizables. |
| Reflexión semanal (`SEMANA`) | `WhisperForm`, pestaña "Semanal" | `posts/create`, `objectives/previous-week` | `entries` | Ninguno | M | No aparece en `PLAN_*`. El servidor comprueba duplicado por día, no por semana (solo el cliente limita a una/semana). El PDF la rechaza (`pdfEntrySchema.franja` solo DIA/NOCHE). |
| Feed, likes, reposts | `/feed`, `Feed.tsx` | `feed`, `likes*`, `reposts*` | `entries`, `likes`, `reposts` | Ninguno | S | Realtime en `public:entries/likes/reposts` (`PostContext`). Contadores públicos ocultos (`SHOW_PUBLIC_COUNTS=false`, rama "no-dopamine"). |
| Follows | `FollowButton`, listas | `follows`, `follows/list,status` | `follows` | Ninguno | S | Triggers de contadores en DB. Push por seguido que publica (`follow_post`). |
| DMs 1:1 | `/messages`, `Dm*` | `messages/start`, `messages/conversations`, `messages/[id]` | `conversations`, `direct_messages` | Ninguno | S | Exige follow mutuo (`lib/mutual-follow.ts`). Realtime por conversación y bandeja. |
| Búsqueda | `/search` | `users/search` | `users` | Ninguno | B | `ilike` sobre nombre/alias/bsy_id, paginada. Solo usuarios. |
| Perfil | `/profile` (1.025 líneas) | `user/update-name,bio,photo,delete-photo,settings,account` | `users`, bucket `avatars` | Ninguno | S | Foto WebP comprimida en cliente, bio, privacidad, preferencias de notificación, enlace a `/invitar`. Borrado de cuenta (`DELETE user/account`). **Sin enlace a plan/facturación.** |
| Estadísticas + calendario | `StatsSection`, `ActivityCalendar` | (lectura anon directa, `useChartData`, `useActivityData`) | `entries`, `objectives` | Ninguno (la ventana de 30 días de §5.1 NO existe) | B | 4 pestañas: actividad semanal, calendario, emociones, objetivos. Lee con la anon key, no por API. |
| Racha silenciosa | Perfil | `user/streak` (antigua), `lib/streak.ts` | `entries` | Ninguno | S | Día de gracia semanal (`utils/streak-helpers.ts`, 100 % tests). |
| On This Day | `OnThisDaySection` (perfil) | (anon directa) | `entries` | Ninguno (sin límite de 1 año) | B | Hace 1, 3, 6, 12, 24 meses. |
| Peak-end memory | `PeakEndMemory` tras publicar | `posts/memory-line` | `entries` | Ninguno | B | Una línea de un whisper propio de hace ≥ 7 días. |
| Objetivos diarios | `ObjectivesList`, `WhisperForm` | `objectives`, `objectives/today,previous-week,batch` | `objectives` | Ninguno | S | `batch` sin llamadores. |
| Hábitos (CRUD, wizard) | `/habits`, `/habits/new`, `/habits/edit/[id]` | `habits`, `habits/[id]`, `habits/log`, `habits/stats`, `habits/chart-data` | `habits`, `habit_logs` | **Base 3 activos; Plus/Pro techo 20** (`POST` y reactivación por `PATCH`) | S | 22 plantillas en 6 categorías (`lib/habit-templates.ts`). Modos: días concretos o X/semana; tracking `binary`/`quantity`/`timer`; color, icono, recordatorio por hábito. |
| Niveles de progresión | `HabitLevelRow`, `HabitProgressionConfig` | `habits/[id]/levels,advance-level,decrease-level` | `habit_levels` | Ninguno (`/precios` lo lista en todos) | S | Tab "Progreso". |
| Insignias 21d/90d | `HabitBadge` | `habits/badges`, `habits/[id]/badge-progress`, `cron/check-badges` | `habit_badges` | Ninguno | M | Se conceden por cron que **no está programado en ningún entorno** (AUDITORIA P1-9). |
| Partners de accountability | `HabitLinkSection`, modales | `habits/links*` | `habit_links` | Ninguno (máx. 10 vínculos activos, igual para todos) | S | Push al solicitar, responder y completar. |
| Intención si-entonces | `habit-wizard` | `habits` | `habits.if_then_cue/action` | Ninguno | B | Obligatoria en el wizard, opcional en API. Solo se guarda y se muestra. |
| Hitos de hábito (21/66 reps, retomas) | Toast en `/habits` | `habits/log` | `habit_logs` | Ninguno | S | Push `habit_milestone`. |
| Evolución de hábito | `HabitEvolution.tsx`, `HabitCalendar.tsx` | `habits/[id]/evolution` | — | — | **X** | Componentes sin ningún import fuera de sus tests; la ruta y `fetchEvolution` solo los alimenta ese componente. |
| Iniciativas (unirse, chat, check-in, stats) | `/habits` pestaña Comunidad, `/initiatives/[id]` | `initiatives*`, `[id]/join,leave,checkin,messages,participants,progress`, `cron-stats` | `initiatives`, `initiative_participants`, `initiative_logs`, `initiative_daily_stats`, `initiative_messages`* | Unirse: ninguno. **Crear: Pro** (admin también) | S/M | Tracking `binary`/`quantity`/`timer`, racha comunitaria, chat realtime, anillo de progreso. Pushes por `cron-stats` (sin programar). **Crear/editar/borrar solo existe en `/admin`** (ver §4). |
| Retos de admin | Banner en `NoticeSlot`, toggle en `WhisperForm`, `/admin` | `challenges*` | `challenges`, `challenge_entries` | Solo admin crea | B | Un reto activo etiqueta whispers. |
| Manifestaciones | `ManifestationSection/Card`, perfil | `manifestations*` (+`fulfill`, `reaffirm`) | `manifestations`, `manifestation_logs` | **Base 1 activa; Plus/Pro ilimitadas** (POST y reactivación) | S | Máx. 200 car., reafirmar al publicar, celebrar cumplida, exportable como imagen. |
| Timer de foco | `FloatingTimer`, `HabitCard`, `InitiativeCheckinButton` | reutiliza `habits/log` e `initiatives/[id]/checkin` | `habit_logs.value`, `initiative_logs.value` | Ninguno (el comentario de `entitlements.ts` dice "timer → Plus"; `pricing.ts` lo da a todos) | B | Ver abajo. |
| Export imagen | `SocialShareModal` | `generate-image` | — | **Marca de agua en Base; sin marca en Plus/Pro** | S | Modos whisper, bubble, sticker, manifestación (Puppeteer). Sin sesión también funciona (invitados). |
| Export PDF | `DownloadPDFModal` | `generate-pdf` | — | **Plus/Pro (403 `upgradeRequired`)** | M | Hasta 1.000 whispers. Rechaza `SEMANA`. Es el único "descargar mis datos" y está de pago (ver §4). |
| Export Excel de hábitos | `HabitChartsSimple` | (cliente, `exceljs`) | — | Ninguno | B | Oculto bajo gráficas. |
| Notificaciones push | Perfil: `NotificationPreferencesPanel`, `ReminderSlotSelector` | `notifications/register,cron-reminders`, `user/notification-preferences`, `user/reminder-slot` | `push_tokens`, `notifications`, `users.notification_preferences/reminder_slot` | Ninguno | S | 18 tipos en 6 categorías; recordatorio único diario (mañana 10:00 / tarde 15:00 / noche 21:30); `PUSH_ENABLED=false` en STG. Avisos de billing obligatorios. |
| Referidos / afiliados | `/invitar`, admin | `referrals/capture,me`, `admin/affiliates*` | `affiliates`, `referral_codes`, `referrals`, `referral_rewards`, `affiliate_commissions`, `affiliate_payouts` | Ninguno | S | 1 mes de Plus por amigo activado (máx. 6/año). Comisión 10 % × 12 meses (sin cobrar de verdad hasta Stripe live). |
| Billing | `/precios` | `billing/checkout,portal,founders`, `webhooks/stripe`, `cron/trial-expiry,renewal-reminders` | `plans`, `subscriptions`, `founders`, `app_config`, `stripe_events`, `product_events` | n/a | M | Probado en test. Sin superficie dentro de la app (ver §4). |
| Admin | `/admin` | `admin/*`, `challenges`, `initiatives` | varias | `role='admin'` | S | Pestañas: entradas, retos, iniciativas, config, suscripciones, validación, afiliados. |
| Modo invitado | `/guest` | (insert directo con anon key) | `entries` | n/a | B | Nombre en `sessionStorage`, un solo whisper, RLS lo limita a `guest=true`. |
| PWA / offline | `manifest.json`, `sw.js`, `offline.html`, `InstallPrompt`, `OfflineBanner` | — | — | — | B | SW `beshy-v4` manual: network-first, fallback offline, cache de estáticos. No hay cola offline de escrituras. Push SW con dedupe. |
| Landing/legal/SEO | `(landing)`, `legal/*` | — | — | — | M | Textos legales con `[PENDIENTE]` (PLAN_SALIDA P0-8a). |
| **Book club** | **ninguna** | **ninguna** | `book_club_*` (7 tablas) | — | **X** | Solo existe en el `pg_dump` de PROD (nota en `PLAN_MVP_MONETIZACION.md:340`). Cero migraciones y cero código en el repo. |

\* `initiative_messages`, `habit_logs.value`, `habits.tracking_type/target_value/unit/icon/category/reminder_time`, `entries.mood` y `users.*` existen en el código pero no en migraciones versionadas: el esquema real vive en la DB, no en el repo.

### Qué hace exactamente el timer de foco

- `useTimer` guarda `{habitId, startedAt}` **solo en localStorage** (`beshy-active-timer`). Un único timer a la vez, por dispositivo y navegador; no hay pausa. Se calcula por reloj de pared (sobrevive a recargas y a pestañas; caduca a las 24 h).
- Solo arranca desde un hábito de tipo `timer` (`HabitCard`/`/habits`) o una iniciativa de tipo `timer` (`InitiativeCheckinButton`). No hay un timer "libre" ni cuenta atrás tipo pomodoro.
- `FloatingTimer` (píldora fija arriba en el layout `(app)`) muestra mm:ss, navega al hábito/iniciativa y, al parar, hace `floor(min)` y envía **minutos** con `POST habits/log` (suma al valor del día) o `POST initiatives/[id]/checkin`. Menos de 1 minuto se descarta.
- Persistencia = un único `habit_logs.value` acumulado por hábito y día (clave única `habit_id + completed_at`). No se guarda inicio, fin, duración de cada sesión, ni interrupciones. Sin estadísticas específicas de foco: los minutos aparecen como "cantidad" en las gráficas de hábitos.
- Si el usuario cierra sin parar, el timer queda en localStorage y los minutos se pierden al caducar.

## 2. Qué sirve para un pilar "sesiones de foco construyen una ciudad"

**Existe y se puede reutilizar**
- Entrada de datos: `habit_logs.value` (minutos por hábito y día) e `initiative_logs.value`, con `tracking_type='timer'` ya modelado y validado por Zod. Rachas y racha comunitaria (`streak-helpers.ts`, `initiatives.community_streak`).
- Contenedores de grupo: iniciativas (participantes, check-in, stats diarias, chat realtime, anillo de progreso, `max_participants`) como "barrio" o "ciudad compartida".
- Social: follows y follow mutuo, perfil con foto, `search`, DMs.
- Realtime ya conectado (Supabase `postgres_changes` en entries/likes/reposts/DM/initiative-chat); no hay Presence ni Broadcast.
- Push: 18 tipos con preferencias, plantillas de milestones, cron cada 15 min, `sendPushToUserIfEnabled`, franja de recordatorio.
- Infra: `product_events` + `track()` (18 eventos), `app_config` para ajustar parámetros, entitlements por `requireMinPlan`, generación de imagen server-side (compartir la ciudad).
- Insignias 21d/90d y niveles como semilla de "desbloqueos".

**Falta**
- Modelo de **sesión de foco**: `focus_sessions(user_id, started_at, ended_at, planned_s, actual_s, status, habit_id?, initiative_id?)` con inicio en servidor. Hoy el cliente decide cuánto duró (se podría falsear) y no hay histórico.
- Timer robusto: pausa, cuenta atrás, modo libre, sincronización entre dispositivos, detección de abandono (`visibilitychange` ya existe a medias), notificación de fin.
- **Libro de recompensas** (ledger append-only de recursos/XP con origen idempotente) y reglas anti-farmeo.
- **Estado del mundo**: `city_state`, catálogo de edificios/terreno, colocación, evolución, decaimiento (o no, por coherencia "sin dopamina"), historial. Nada de esto existe, ni siquiera como tabla.
- **Grafo social entre ciudades**: visitar, ciudades de iniciativa/equipo, ranking opcional. Hoy solo hay follows entre personas.
- Superficie en la UI (pantalla de ciudad, navegación, render: SVG/canvas) y export/compartir.
- Gating y precios: ninguna palanca de plan está conectada al foco.

## 3. Código muerto y trabajo a medias

**Borrar antes de lanzar (confirmado sin llamadores en `src`/`e2e`)**
- Rutas: `api/internal/rate-limit` (la AUDITORIA ya pide borrarla, y `lib/redis.ts` si no se usa), `likes/direct`, `objectives/batch`, `notifications/send` (+ `INTERNAL_API_KEY`), `notifications/test-push`, `notifications/tokens-status`, `notifications/status`, `user/available-bsy-ids`.
- Cadena antigua de recordatorios: `hooks/useReminderNotifications.ts` (sin uso) y las rutas que solo alimenta: `user/streak`, `user/today-posts`, `notifications/schedule-reminders`. Siguen con la definición vieja de racha.
- `hooks/useStats.ts` (cuenta tablas completas con anon key; sin uso), `components/HabitEvolution.tsx`, `components/HabitCalendar.tsx`, `habits/[id]/evolution` y `fetchEvolution`.
- `compose.yaml`, Dockerfile y `scripts/*podman*` (la CLAUDE.md ya dice que no reflejan el despliegue real).

**Terminar o decidir**
1. **Crear iniciativas para Pro**: el gate de servidor existe, pero no hay formulario fuera de `/admin`. Hoy Pro no puede usar su función estrella.
2. **Crons**: `check-badges`, `initiatives/cron-stats` y los de trial/renovación sin programar en STG ni PROD. Sin ellos no hay insignias ni pushes de iniciativas.
3. `SEMANA`: o se documenta y se cierra (duplicado por semana en servidor, PDF) o se retira.
4. Book club: decidir si se elimina de PROD o se migra; ahora es deuda invisible.
5. Superficie de plan dentro de la app: nada muestra el plan actual, los límites ni el portal; los 403 `upgradeRequired` no se interpretan en ninguna pantalla (se queda en mensaje de error genérico), y `/precios` solo se enlaza desde la landing.
6. Esquema fuera de migraciones (nota bajo la tabla) y RLS para las tablas nuevas.
7. Guest: sigue escribiendo con anon key; no hay ruta de servidor con rate limit.

## 4. Dónde se debilita la división de planes

Con el servidor tal cual, **Plus vs Pro** se reduce a esto:

| | Plus | Pro |
|---|---|---|
| Hábitos / manifestaciones ilimitados | Sí | Sí (idéntico) |
| Export sin marca y PDF | Sí | Sí (idéntico) |
| Crear iniciativas | No | Sí en la API, **sin UI para usuarios** |

Es decir: en la práctica, **Pro no ofrece nada que un usuario pueda tocar**; solo cambia el precio (9,99 frente a 5,99 al mes). El "Chat, check-ins y estadísticas en tus iniciativas" de `PLAN_FEATURES` no está gateado por separado: cualquier participante los tiene gratis en cualquier iniciativa. Además:

- **Base ya incluye casi todo lo valioso**: niveles, insignias, partners, timer, DMs, retos, referidos, estadísticas y On This Day son iguales en los tres planes. Lo que se cobra es cantidad (3 hábitos, 1 manifestación), marca de agua y PDF. Los diferenciadores de §3.2 de `PLAN_SALIDA` (ventana de estadísticas, partners por plan, tope de iniciativas, informe mensual, preguntas guiadas) siguen sin construir.
- **El trial de 14 días es Pro**, que apenas aporta sobre Plus: no hay "momento wow" que se pierda al expirar, salvo crear iniciativas (que no se puede).
- **El PDF es el único "descargar mis datos"** y va de pago, a la vez que `PLAN_SALIDA §3.3` dice "exportar los propios datos (RGPD) = no cobrar nunca". No hay export de datos completo (JSON) para Base.
- La recompensa por referidos (1 mes de Plus) regala PDF y export sin marca; coste bajo, pero acostumbra a Plus sin lo que de verdad lo justificaría.
- Techo técnico de 20 hábitos activos en todos los planes: "ilimitados" es publicidad engañosa si Pro se vende por eso.
- Ni `/precios` ni el perfil muestran qué plan tienes; sin visibilidad del límite, el `paywall_viewed` se emite pero el usuario no ve un CTA.

**Implicación para el nuevo pilar:** el foco/ciudad es la primera palanca real que puede separar Plus de Pro (p. ej. ciudades compartidas y de equipo, edificios cosméticos persistentes, histórico y estadísticas de foco) sin vender escritura ni social. Conviene que el timer actual siga gratis (`PLAN_SALIDA §3.3`) y se gatee solo la profundidad.
