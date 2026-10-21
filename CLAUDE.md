# BESHY Whisper - Reglas del Proyecto para Claude Code

## Proyecto

App social de journaling anónimo. Los usuarios publican "whispers" diarios (franja DÍA y NOCHE, con modo guiado y preguntas propias en Pro), dan likes, repostean, siguen a otros usuarios, envían mensajes directos 1:1 (con follow mutuo), gestionan objetivos diarios, trackean hábitos (daily/weekly, con niveles de progresión, insignias 21d/90d y partners de accountability), se comen su "sapo" del día (la tarea que más evitan, con primer paso de 2 minutos, árbol de pasos, plantillas por bloqueo, recordatorio, historial, revisión semanal y sapo compartido según plan), hacen sesiones de foco validadas en servidor (eligen qué edificio construir, pausa, tope diario, historial), mantienen rachas de publicación, participan en iniciativas grupales (chat, check-ins, stats; los usuarios Pro pueden crearlas) y retos creados por admins, escriben manifestaciones/afirmaciones, buscan usuarios, personalizan su perfil (foto + bio, plan visible), denuncian contenido y bloquean usuarios, escriben a soporte desde `/ayuda` (mensajes en la pestaña Soporte de admin), exportan todos sus datos en JSON (gratis), pueden borrar su cuenta, reciben push notifications (20 tipos, con preferencias granulares; incluido el aviso de fin de sesión de foco) y exportan whispers como imagen/PDF. La navegación principal es Feed · Hoy (`/habits`: Hábitos, Sapo, Foco, Progreso, Comunidad) · Crear · Pueblo · Perfil, con los mensajes en el icono de sobre de la cabecera del feed y del lateral de escritorio. El "Pueblo a tinta" (`/pueblo`) se dibuja a partir de las sesiones de foco, los sapos comidos y los hábitos (barrios y niveles por plan, placas, modo papel, día de descanso, visitas con notas entre follows mutuos). Planes Base/Plus/Pro con Stripe. Hay modo invitado y panel de administración. Dominio de producción: `whisper.beshy.es`; entorno de staging en `staging.whisper.beshy.es` (ver sección Deployment).

Esta lista se auditó contra el código el 2026-09-09 porque la versión anterior de este párrafo llevaba meses sin incluir DMs, iniciativas, retos, manifestaciones, niveles/insignias de hábitos, timer o búsqueda. Si añades una feature nueva, actualiza este párrafo y `docs/API.md` en el mismo PR — no dejes que este documento se desactualice otra vez.

## Tech Stack

| Capa | Tecnología |
|------|-----------|
| Framework | Next.js 15 (App Router) |
| Lenguaje | TypeScript 5.9 (strict mode) |
| UI | React 18 + Tailwind CSS 3 |
| Auth | NextAuth v4 (JWT, Google + Credentials) |
| Base de datos | Supabase (PostgreSQL + Realtime + RLS) |
| Validación | Zod |
| Hashing | bcryptjs (cost factor 12) |
| Storage | Supabase Storage (avatars bucket, público) |
| Push | web-push (VAPID) |
| Image gen | Puppeteer (server-side HTML → screenshot) |
| Image compress | browser-image-compression (client-side avatar → WebP ~15KB) |
| reCAPTCHA | Google reCAPTCHA v3 |

## Arquitectura

```
src/
├── app/                     # Next.js App Router
│   ├── api/                 # Route Handlers (REST API, server-side)
│   ├── (pages)/             # Pages: feed, create, profile, login, guest, admin, habits
│   ├── layout.tsx           # Root layout (PWA meta, fonts, splash)
│   └── providers.tsx        # ThemeProvider > SessionProvider > PostProvider > AuthWrapper
├── components/              # React client components (Avatar, ProfileEditForm, HabitCard, etc.)
├── context/                 # PostContext (entries + realtime), ThemeContext (día/noche)
├── data/                    # Datos estáticos (quotes, writing-prompts, habit-templates)
├── hooks/                   # Custom hooks (auth, notifications, activity, streak, stats, habits)
├── lib/                     # Clientes externos y lógica compartida
│   ├── supabase.ts          # Cliente anon (client-side reads + writes con RLS)
│   ├── supabase-admin.ts    # Cliente service_role (server-side, bypasses RLS)
│   ├── logger.ts            # Logger estructurado con integración Sentry
│   ├── push-notify.ts       # Configuración VAPID centralizada + helpers de push
│   ├── constants.ts         # Constantes compartidas (regex, thresholds, time windows)
│   └── schemas/             # Zod schemas compartidos
├── types/                   # Declaraciones TypeScript (.d.ts)
├── utils/                   # Funciones puras (format, UUID, html-escape, crypto, date-helpers)
└── middleware.ts             # Rate limiting por IP en /api/*
```

### Flujo de auth
NextAuth maneja sesiones JWT. `auth.uid()` de Supabase siempre es NULL porque no usamos Supabase Auth. Los API routes usan `getServerSession()` + `supabaseAdmin` (service_role, bypasses RLS). El client-side usa `supabase` (anon key) con RLS permisivo para reads.

### Sesión JWT (campos custom)
`id`, `alias`, `bsy_id`, `name`, `role`, `profile_photo_url`, `bio`

### Jerarquía de providers
```
ThemeProvider → SessionProvider (15min refetch) → PostProvider → AuthWrapper (NameInputModal)
```

### Realtime
PostContext mantiene canales Supabase para `public:entries` (INSERT/DELETE) y `public:likes` (INSERT/DELETE).

## Reglas Estrictas

### TypeScript
- NUNCA usar `any`. Ni `as any`, ni `: any`, ni `<any>`. Usar `unknown` + type guards, interfaces, o genéricos
- NUNCA usar `@ts-ignore` o `@ts-expect-error`
- Parámetros de función y return types deben estar tipados explícitamente
- Usar `readonly` para props y datos inmutables

### Imports y Path Aliases
- SIEMPRE usar el alias `@/` para imports. NUNCA usar rutas relativas con `../` excepto en tests colocados (`__tests__/`) que importan su módulo adyacente
- `@/*` está configurado en `tsconfig.json` apuntando a `./src/*`
- Ejemplos correctos: `import { supabaseAdmin } from '@/lib/supabase-admin'`, `import { authOptions } from '@/app/api/auth/[...nextauth]/auth'`
- Ejemplo incorrecto: `import { authOptions } from '../../auth/[...nextauth]/auth'`

### Iconos (SVG > Emoji)
- PREFERIR Lucide React SVG icons en la UI para una apariencia profesional
- Emojis son aceptables donde encajen naturalmente (contenido generado por usuarios, notificaciones push, HTML de image generation, contextos donde un emoji aporta calidez)
- Para iconos funcionales (navegación, indicadores, acciones, estados vacíos, categorías) → usar siempre SVG
- `src/lib/icon-map.ts` contiene todos los mapeos de iconos (mood, habit, category, emoji→id)
- `src/components/AppIcon.tsx` es el componente unificado para renderizar iconos
- Backward compat: `AppIcon` convierte emojis antiguos de la DB a Lucide automáticamente via `EMOJI_TO_ICON_ID`
- Para añadir un icono nuevo: agregar entrada en `icon-map.ts` y usar `<AppIcon>` en el componente
- Para Lucide directo (sin AppIcon): `import { IconName } from 'lucide-react'` con `strokeWidth={2}`

### Validación con Zod
- TODA ruta API DEBE validar su input con un schema Zod definido al inicio del archivo
- Schemas compartidos van en `src/lib/schemas/`
- SIEMPRE usar `.safeParse()`, NUNCA `.parse()`
- Devolver 400 con `parsed.error.flatten().fieldErrors` cuando falla la validación

### Notificaciones (regla de diseño)
- TODA nueva feature que envíe push notifications DEBE registrar su tipo en `NOTIFICATION_TYPES` y `NOTIFICATION_CATEGORIES` (en `src/types/notification-preferences.ts`)
- TODA notificación nueva DEBE usar `sendPushToUserIfEnabled()` en vez de `sendPushToUser()` directamente
- Esto garantiza que el usuario pueda desactivar cualquier tipo de notificación desde su perfil
- Las preferencias se almacenan como JSONB sparse en la columna `notification_preferences` de `users` (solo valores `false`; `null` = todo habilitado)
- Para envíos batch (cron, followers): usar `getBatchUserPreferences()` + `isNotificationEnabled()` en vez de queries individuales

### Seguridad (Zero Trust / OWASP Top 10 / Security by Design)

**Principios fundamentales:**
- **Zero Trust**: valida todo, confía en nada. Cada capa verifica independientemente. No asumir que ninguna entrada, sesión, header, o dato intermedio es seguro o legítimo
- **Security by Design**: la seguridad no es un afterthought, es un requisito desde la primera línea de código
- **Security by Default**: cada nueva feature se entrega bloqueada, no abierta. Permisos mínimos siempre
- **Worst Case First**: todo input es potencialmente malicioso — query params, headers, body, cookies, session claims
- **Minimizar superficie de exposición**: exponer solo lo estrictamente necesario. No endpoints de debug, no datos extra en respuestas
- **No depender de la buena voluntad del usuario**: construir sistemas que no puedan ser abusados

**Reglas concretas:**
- Comparaciones de secretos con `crypto.timingSafeEqual()` (NUNCA `===` para tokens/secrets)
- Escapar SIEMPRE contenido de usuario inyectado en HTML (función `escapeHtml()` de `src/utils/html-escape.ts`)
- TODA ruta que modifica datos DEBE verificar sesión Y ownership (prevención IDOR)
- `supabaseAdmin` (service_role) SOLO en API routes server-side, NUNCA en client-side
- `supabase` (anon key) SOLO para operaciones de lectura desde el cliente
- NUNCA loguear datos sensibles (passwords, tokens, objetos de sesión completos)
- NUNCA exponer detalles internos de error en respuestas de producción
- Rate limiting está en `middleware.ts` — no hacer bypass
- RLS está habilitado en Supabase — `supabaseAdmin` lo bypassa intencionalmente

**Checklist OWASP rápido:**
1. **Injection**: Supabase SDK parametriza queries. No concatenar SQL
2. **Broken Auth**: NextAuth JWT + bcrypt. Migración dual-hash SHA256→bcrypt
3. **Sensitive Data Exposure**: .env.local para secrets. Nunca hardcodear
4. **XXE**: No procesamos XML
5. **Broken Access Control**: Session + ownership check en toda mutación. Role-based admin
6. **Security Misconfiguration**: CSP, HSTS, X-Frame-Options en next.config.ts
7. **XSS**: Escapar user content en HTML templates. React escapa JSX por defecto
8. **Insecure Deserialization**: Zod valida estructura de inputs
9. **Known Vulnerabilities**: Dependencias actualizadas. Snyk para monitoreo (futuro)
10. **Insufficient Logging**: Logger estructurado (sin datos sensibles)

### UI / Responsive
- TODO componente y página DEBE ser completamente responsive (mobile-first con Tailwind breakpoints)
- Mobile es la plataforma principal (PWA). Diseñar primero para mobile, luego adaptar a desktop
- Usar clases responsive de Tailwind (`sm:`, `md:`, `lg:`) en lugar de media queries custom
- Testear visualmente en viewports: 375px (mobile), 768px (tablet), 1024px+ (desktop)

### Clean Code y Arquitectura

**Principios fundamentales:**
- Código autoexplicativo ANTES que comentarios. Los comentarios solo explican el POR QUÉ cuando no es obvio
- NO poner comentarios tipo `// Get the session`, `// Return response`, `// Import dependencies`
- No archivos temporales (no `.tmp.tsx`, no `-fixed.ts`, no `-old.ts`)

**DRY (Don't Repeat Yourself):**
- Utilidades compartidas en `src/utils/`, tipos en `src/types/`, schemas Zod en `src/lib/schemas/`
- Si una función aparece en más de un archivo, DEBE extraerse a `src/utils/` o `src/lib/`
- Funciones de fecha reutilizables (`getTodayDate`, `isFutureDate`, `formatDate`) van en `src/utils/date-helpers.ts`
- Constantes compartidas (regex, thresholds, time windows) van en `src/lib/constants.ts`
- Configuración de web-push (VAPID) se centraliza en `src/lib/push-notify.ts` — NUNCA duplicar `webpush.setVapidDetails()` en cada ruta

**Separación de responsabilidades:**
- Los route handlers se limitan a: validar sesión → validar input (Zod) → llamar lógica de negocio → devolver respuesta
- La lógica de negocio compleja (>30 líneas) DEBE extraerse a funciones en `src/lib/` o `src/utils/`
- Funciones de más de 50 líneas deben dividirse en funciones más pequeñas con nombres descriptivos
- Funciones con más de 3 parámetros deben usar un objeto tipado como parámetro (interface/type)

**No magic numbers:**
- Toda constante numérica con significado semántico debe ser una constante con nombre descriptivo
- Ejemplos: `const MORNING_START_MINUTES = 600` (no `if (minutes > 600)`), `const MAX_PARTICIPANTS_NOTIFY = 50`

**Logger (OBLIGATORIO en todo el proyecto):**
- NO `console.log` en producción. Usar el logger de `src/lib/logger.ts`
- NO `console.error` ni `console.warn` en componentes React ni contexts — usar `logger.error()` y `logger.warn()`
- `logger.error()` envía automáticamente a Sentry
- `logger.warn()` crea breadcrumb en Sentry

### Git
- Conventional commits oneline: `feat:`, `fix:`, `sec:`, `refactor:`, `test:`, `docs:`, `chore:`
- NUNCA añadir "generated by Claude" ni coautoría
- Ramas: `feature/descripcion` o `bugfix/descripcion`
- NUNCA commitear .env, credentials, archivos de debug
- .mcp.json NUNCA se commitea (está en .gitignore)

### Testing

**Framework:** Vitest + React Testing Library

**Ubicación:** `__tests__/` junto al módulo o sufijo `.test.ts` / `.test.tsx`

**Coverage targets (Testing Pyramid):**

| Capa | Target | Qué testear |
|------|--------|-------------|
| `src/utils/`, `src/lib/`, `src/lib/schemas/` | **100%** | Funciones puras, helpers, validaciones Zod, lógica de negocio extraída |
| `src/app/api/` (API routes) | **80%** | Happy path, errores de validación (Zod), errores de auth (401/403), ownership (IDOR), edge cases |
| `src/components/` | **80%** | Renderizado condicional, interacciones de usuario, estados de loading/error, props edge cases |
| `src/hooks/` | **80%** | Lógica de estado, side effects, valores de retorno, cleanup |
| `src/types/`, `*.d.ts` | **0%** | No hay lógica que testear — son solo declaraciones |

**Regla de oro:** toda nueva feature o bugfix DEBE incluir tests de las funciones y rutas que toca. No se acepta código nuevo sin tests de lo clave.

**Patrones de testing:**
- Mock de Supabase a nivel de módulo (no por test)
- Mock de NextAuth `getServerSession` para tests de API routes
- Para componentes: `render()` + `screen.getByRole/Text` + `userEvent` para interacciones
- Para hooks: `renderHook()` de `@testing-library/react`
- Tests deben ser independientes entre sí (no compartir estado mutable)

**Scripts:** `pnpm test`, `pnpm run test:run`, `pnpm run test:coverage`

### Estructura de API Routes
Patrón estándar para toda ruta:
```typescript
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { z } from 'zod';

const requestSchema = z.object({
  // definir schema
});

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const body = await request.json();
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  // lógica de negocio con supabaseAdmin
}
```

## Variables de Entorno Requeridas

```
NEXT_PUBLIC_SUPABASE_URL          # URL del proyecto Supabase
NEXT_PUBLIC_SUPABASE_ANON_KEY     # Clave anon (client-side, RLS activo)
SUPABASE_SERVICE_ROLE_KEY         # Clave service_role (server-side, bypasses RLS)
NEXTAUTH_SECRET                   # Secret para JWT (mín 32 bytes hex)
NEXTAUTH_URL                      # URL canónica (https://whisper.beshy.es en prod)
GOOGLE_CLIENT_ID                  # OAuth Google
GOOGLE_CLIENT_SECRET              # OAuth Google
NEXT_PUBLIC_RECAPTCHA_SITE_KEY    # reCAPTCHA v3 site key
RECAPTCHA_SECRET_KEY              # reCAPTCHA v3 server key
NEXT_PUBLIC_VAPID_PUBLIC_KEY      # Web Push VAPID public
VAPID_PRIVATE_KEY                 # Web Push VAPID private
VAPID_EMAIL                       # mailto: para Web Push
```

Opcionales (para cron/webhooks):
```
CRON_SECRET                       # Auth para cron endpoint
WEBHOOK_SECRET                    # Auth para webhook de likes
INTERNAL_API_KEY                  # Auth para endpoint de envío de notificaciones
```

Opcionales (billing — MVP de monetización, ver `docs/PLAN_MVP_MONETIZACION.md`):
```
STRIPE_SECRET_KEY                 # sk_test_/sk_live_. Sin ella, /api/billing/* y
                                   # /api/webhooks/stripe responden 503 (src/lib/stripe.ts)
STRIPE_WEBHOOK_SECRET             # whsec_... del endpoint configurado en el dashboard de Stripe
```

Opcionales (entorno / despliegue — ver `src/lib/constants.ts`):
```
NEXT_PUBLIC_APP_ENV                # 'staging' en STG; ausente/otro valor = producción.
                                    # Activa noindex (robots.ts, layout.tsx) y
                                    # environment='staging' en Sentry.
NEXT_PUBLIC_BASE_URL               # Origin canónico usado en metadata, OG, sitemap,
                                    # robots y JSON-LD. Default: https://whisper.beshy.es
NEXT_PUBLIC_SUPPORT_EMAIL          # Email público de soporte (mailto en /ayuda). Sin ella,
                                    # solo se ofrece el formulario de /ayuda.
PUSH_ENABLED                       # 'false' desactiva TODO push saliente
                                    # (src/lib/push-notify.ts) sin tocar VAPID.
                                    # Obligatorio 'false' en STG mientras comparta
                                    # usuarios/tokens con PROD.
```

## Deployment

> **REGLA: PROD no se toca sin aprobación explícita.** El checkout de producción es
> `/home/beshy/beshy-whisper`. No hacer `git pull`, `pm2 reload/restart beshy-whisper`
> (sin `-staging`), ni escribir claves live de Stripe ahí salvo que el usuario lo pida
> de forma explícita para ese paso. Todo el desarrollo del MVP de monetización se hace
> en ramas y se despliega solo en STG (ver abajo). Detalle completo del plan en
> `docs/PLAN_MVP_MONETIZACION.md`.

### Runtime real: PM2 (no Podman)
El despliegue real de PROD y STG es **PM2**, gestionado por el usuario del sistema
`beshy`. El `compose.yaml`/Dockerfile (Podman) existen en el repo pero llevan meses sin
usarse — no reflejan cómo se despliega hoy. No asumir que un `podman-compose up` tiene
ningún efecto sobre el servicio real.

- **PROD**: proceso PM2 `beshy-whisper`, puerto 4000, `env_file: .env.local`, definido en
  `ecosystem.config.js` (cwd `/home/beshy/beshy-whisper`). Nginx + certbot delante en
  `whisper.beshy.es`.
- **STG**: proceso PM2 `beshy-whisper-staging`, puerto 4001, checkout independiente en
  `/home/beshy/beshy-whisper-staging`. Nginx delante en `staging.whisper.beshy.es`.
  Comparte el mismo proyecto Supabase que PROD (ver reglas de aislamiento en
  `docs/PLAN_MVP_MONETIZACION.md` §3); su `.env.local` ya usa claves VAPID y secretos de
  cron/webhook **propios**, distintos de PROD, y `PUSH_ENABLED=false`.
- Todos los procesos corren como el usuario `beshy`; si operas como root usa
  `sudo -u beshy pm2 ...` y `sudo -u beshy git ...` para no dejar ficheros con
  propietario incorrecto en esos directorios.
- **IMPORTANTE sobre `ecosystem.config.js`**: `pm2 restart <nombre>` NO relee el
  fichero. Para aplicar un cambio de verdad: `pm2 delete <nombre> && pm2 start
  ecosystem.config.js && pm2 save`, y verificar después con `pm2 jlist`. Ver los
  comentarios al inicio de `ecosystem.config.js` para el detalle completo (varios
  incidentes reales documentados ahí).

### Cómo desplegar a STG
Ver `docs/RUNBOOK_STG.md`. Resumen: en `/home/beshy/beshy-whisper-staging`,
`sudo -u beshy git fetch/checkout` de la rama a probar, `pnpm install --frozen-lockfile`,
`pnpm build`, `sudo -u beshy pm2 reload beshy-whisper-staging`.

### Comandos útiles
- **Health check PROD**: `curl https://whisper.beshy.es/api/health`
- **Health check STG**: `curl -H "Host: staging.whisper.beshy.es" http://127.0.0.1:4001/api/health`
- **Logs**: `sudo -u beshy pm2 logs beshy-whisper` / `beshy-whisper-staging`
- **Estado**: `sudo -u beshy pm2 list` / `sudo -u beshy pm2 jlist`

## Integraciones Futuras

Estas integraciones están planificadas. Al implementarlas, consultar `docs/INTEGRATIONS.md`:

| Integración | Propósito | Estado |
|------------|----------|--------|
| **Snyk** | Escaneo de vulnerabilidades en dependencias (CI) | Planificado |
| **Sentry** | Error tracking + performance monitoring (client + server) | Integrado |
| **Microsoft Clarity** | Session recordings + heatmaps (solo client) | Planificado |
| **SonarQube** | Análisis estático de código (quality gates) | Configurado (`sonar-project.properties`) |
| **Offline-first PWA** | SW cache, offline fallback, offline banner, error boundaries | Implementado |

## Checklist Pre-Implementación (OBLIGATORIO antes de cada tarea)

Antes de escribir código en cualquier tarea, verificar:

1. **Imports**: usar `@/` en todo import (nunca `../../`)
2. **Validación Zod**: toda ruta API valida con `.safeParse()` y schema en `src/lib/schemas/`
3. **Session + ownership**: toda mutación verifica sesión (401) y ownership (403)
4. **Logger**: usar `logger` de `@/lib/logger` en vez de `console.*` (en API routes Y componentes)
5. **DRY**: antes de crear una función, buscar si ya existe en `src/utils/` o `src/lib/`
6. **Tests**: escribir tests de toda función/ruta nueva o modificada. Seguir la Testing Pyramid
7. **TypeScript**: sin `any`, sin `@ts-ignore`, tipos explícitos
8. **Constantes**: sin magic numbers, extraer a constantes con nombre
9. **Tamaño**: funciones <50 líneas, >3 params → objeto tipado
10. **ESLint + Build**: verificar que `pnpm run lint` y `pnpm run build` pasen
11. **Iconos**: preferir Lucide SVG via `<AppIcon>` para iconos funcionales; emojis ok donde aporten calidez
12. **Notificaciones**: si la feature envía push, registrar tipo en `NOTIFICATION_TYPES` y usar `sendPushToUserIfEnabled()`

## Patrones Anti-Duplicación

Lógica compartida ya centralizada — NO volver a duplicar en archivos individuales:

| Utilidad | Ubicación canónica |
|----------|-------------------|
| `getTodayDate()` | `src/utils/date-helpers.ts` |
| `UUID_REGEX` | `src/lib/constants.ts` |
| `countRetomas()`, `RETOMA_THRESHOLD_DAYS` | `src/utils/habit-helpers.ts` |
| VAPID config (`setVapidDetails`) | `src/lib/push-notify.ts` |
| Cálculo de streaks | `src/lib/streak.ts` |
| Constantes de time windows | `src/lib/constants.ts` |
| HTML templates para image gen | `src/utils/image-templates.ts` |

## Documentación Adicional

- `docs/ARCHITECTURE.md` — Arquitectura detallada del sistema
- `docs/SECURITY.md` — Checklist OWASP y políticas de seguridad
- `docs/API.md` — Referencia completa de API routes
- `docs/DATABASE.md` — Schema de base de datos, RLS, funciones RPC
- `docs/TESTING.md` — Guía de testing con Vitest
- `docs/INTEGRATIONS.md` — Guías de integración (Snyk, Sentry, Clarity, SonarQube)
- `docs/REMINDER_SYSTEM_SETUP.md` — Setup del sistema de recordatorios
