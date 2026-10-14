# Seguridad - Checklist y Políticas

## Principios

0. **Zero Trust**: valida todo, confía en nada. Cada capa verifica independientemente. No asumir que ninguna entrada, sesión, header, o dato intermedio es seguro o legítimo
1. **Security by Design**: la seguridad es un requisito desde la primera línea de código, no un afterthought
2. **Security by Default**: cada feature se entrega bloqueada, permisos mínimos siempre
3. **Worst Case First**: asumir que todo input es malicioso — query params, headers, body, cookies, session claims
4. **Minimizar superficie**: exponer solo lo estrictamente necesario. No endpoints de debug, no datos extra en respuestas
5. **No depender del usuario**: los sistemas no deben ser abusables

## OWASP Top 10 - Estado

| # | Vulnerabilidad | Estado | Detalle |
|---|---------------|--------|---------|
| 1 | **Injection** | Mitigado | Supabase SDK parametriza queries. No SQL raw |
| 2 | **Broken Auth** | Mitigado | NextAuth JWT + bcrypt (cost 12). Migración dual-hash SHA256→bcrypt |
| 3 | **Sensitive Data Exposure** | Mitigado | Secrets en .env.local, .gitignore cubre .env*. CSP + HSTS activos |
| 4 | **XXE** | N/A | No procesamos XML |
| 5 | **Broken Access Control** | Pendiente de aplicar | Session + ownership check en mutaciones, admin por rol. RLS real (no permisivo) en `20261014000002_rls_hardening.sql`, sin aplicar todavía: ver sección RLS |
| 6 | **Security Misconfiguration** | Mitigado | CSP, HSTS, X-Frame-Options, Permissions-Policy en next.config.ts |
| 7 | **XSS** | Mitigado | React escapa JSX. `generate-image` usa `escapeHtml()` en todos los templates HTML |
| 8 | **Insecure Deserialization** | Mitigado | Zod valida estructura (en rutas que ya lo usan) |
| 9 | **Known Vulnerabilities** | Mitigado | Dependencias actualizadas. Snyk planificado |
| 10 | **Insufficient Logging** | Mitigado | Logger estructurado en `src/lib/logger.ts` (sanitiza datos sensibles, filtra por nivel en prod) |

## Autenticación

- **Mecanismo**: NextAuth v4 con JWT strategy
- **Providers**: Google OAuth + Email/Password (Credentials)
- **Hashing**: bcryptjs con cost factor 12
- **Migración legacy**: detecta hash SHA256 (hex, 64 chars) vs bcrypt ($2b$/$2a$) y migra automáticamente en login
- **Sesión**: JWT con maxAge 30 días. Campos custom: `id`, `alias`, `bsy_id`, `name`, `role`
- **Admin**: campo `role` en users. Check en `/admin` page y callbacks JWT/session

## Row Level Security (RLS)

> Estado a 2026-10-14. Lo descrito aquí es el estado **tras aplicar**
> `supabase/migrations/20261014000002_rls_hardening.sql`, que está escrita pero
> **todavía no aplicada** en ningún entorno. Hasta que se aplique, rige lo de
> `20250804000011` (políticas `USING (true)` para todo) y las tablas de billing,
> afiliados, `habit_*`, `reposts` y `challenges*` no tienen RLS: con la anon key del
> bundle se puede leer `users.password_hash`, hacer `UPDATE users SET role='admin'`,
> leer todos los DMs o concederse Pro en `subscriptions`. Verificación y cambios de
> cliente necesarios: `docs/RLS_VERIFICATION.md`.

### Estrategia
`auth.uid()` siempre es NULL (NextAuth, no Supabase Auth), así que RLS no puede
distinguir usuarios: todo lo que anon pueda leer lo puede leer **cualquiera**. Por eso:

- Las rutas API usan `supabaseAdmin` (service_role, se salta RLS) y hacen el control real
  (sesión + ownership + rol).
- `anon` y `authenticated` (tratado igual que anon: GoTrue podría emitir JWT
  `authenticated` si los signups están activos) solo tienen lo que el navegador usa hoy,
  inventariado en `docs/RLS_VERIFICATION.md` §1. Nunca UPDATE ni DELETE.
- RLS activo en **todas** las tablas de `public`; las tablas solo de servidor no tienen
  políticas ni privilegios para anon.
- Las tablas nuevas nacen cerradas (se revocan los default privileges de Supabase para
  anon/authenticated). Si el navegador necesita leer una tabla nueva, su migración debe
  incluir `GRANT SELECT ... TO anon, authenticated` y `CREATE POLICY` explícitos.
- Las RPC (`grant_founder_if_available`, `add_like`, etc.) solo son ejecutables por
  service_role.

### Acceso de anon/authenticated por tabla

| Tabla | Acceso | Notas |
|---|---|---|
| `entries` | SELECT filas con `is_private` false/NULL; INSERT solo invitado | INSERT: `guest = true`, `user_id IS NULL`, no privado, mensaje 1-300, nombre ≤ 100, ip ≤ 64, mood ≤ 32, fecha ±1 día; solo 9 columnas. `ip` aún legible (pendiente de cliente) |
| `users` | SELECT de columnas públicas (`id, alias, bsy_id, name, profile_photo_url, bio, created_at, followers_count, following_count`) | Grant por columna, transitorio hasta que el cliente use `public_profiles` |
| `public_profiles` (vista) | SELECT | Mismas columnas públicas; `security_barrier`, corre con permisos del dueño |
| `likes`, `reposts`, `challenges`, `challenge_entries`, `quotes` | SELECT todas las filas | Feed, contadores, Realtime |
| `objectives`, `entry_habit_snapshots` | SELECT solo si el entry padre es público | |
| `direct_messages`, `initiative_messages` | SELECT de `id`, `conversation_id`/`initiative_id`, `created_at` | Solo para que Realtime avise; el contenido se lee por API |
| Resto (`push_tokens`, `notifications`, `follows`, `conversations`, `habits`, `habit_logs`, `habit_levels`, `habit_links`, `habit_badges`, `manifestations`, `manifestation_logs`, `initiatives`, `initiative_participants`, `initiative_logs`, `initiative_daily_stats`, `login_attempts`, `plans`, `subscriptions`, `app_config`, `founders`, `stripe_events`, `product_events`, `affiliates`, `referral_codes`, `referrals`, `referral_rewards`, `affiliate_commissions`, `affiliate_payouts`) | Ninguno | Solo service_role |

## Headers de Seguridad (`next.config.ts`)

- `X-Frame-Options: SAMEORIGIN`
- `X-Content-Type-Options: nosniff`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `Content-Security-Policy`: restrictivo con excepciones para reCAPTCHA, Google Fonts, Supabase, FCM

## Rate Limiting

Implementado en `src/middleware.ts`. Usa Redis como almacenamiento distribuido con fallback a Map en memoria si Redis no está disponible. Ver `docs/ARCHITECTURE.md` para límites por ruta.

**Persistencia**: con Redis, los contadores de rate limiting sobreviven reinicios de contenedor. El fallback en memoria solo aplica en desarrollo local o si Redis cae.

## Secrets

### Nunca commitear
- `.env.local` (cubierto por `.env*` en .gitignore)
- `.mcp.json` (cubierto en .gitignore)
- Claves de Supabase service_role
- NEXTAUTH_SECRET
- Claves VAPID privadas
- CRON_SECRET, WEBHOOK_SECRET, INTERNAL_API_KEY

### Comparación de secrets
SIEMPRE usar `crypto.timingSafeEqual()` para comparar tokens/secrets en runtime. NUNCA usar `===` o `!==`.

```typescript
import { safeCompare } from '@/utils/crypto-helpers';

if (!safeCompare(receivedToken, process.env.WEBHOOK_SECRET || '')) {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}
```

## Prevención XSS

- React escapa JSX automáticamente
- NUNCA usar `dangerouslySetInnerHTML` con contenido de usuario
- Para HTML templates server-side (generate-image), usar `escapeHtml()` de `src/utils/html-escape.ts`
- CSP restringe sources de scripts, styles, imágenes y conexiones

## File Upload Security

### Foto de perfil (`/api/user/update-photo`)
- **Tamaño**: máx 512KB server-side (client-side comprime a ~15KB antes de subir)
- **MIME type**: solo `image/jpeg`, `image/png`, `image/webp`
- **Magic bytes**: validación server-side de cabeceras binarias
  - JPEG: `FF D8 FF`
  - PNG: `89 50 4E 47`
  - WebP: `52 49 46 46...57 45 42 50`
- **Naming**: `{userId}.webp` — no acepta nombres arbitrarios, previene path traversal
- **Storage**: Supabase Storage bucket público con RLS policies (solo el owner puede escribir su propio avatar)

## Brute-force Protection

### Login attempts (`login_attempts` table)
- Registro de cada intento de login (IP + email + timestamp + success)
- Endpoint `/api/auth/check-lockout` verifica bloqueos antes de permitir login
- Limpieza automática de registros >24h via `cleanup_old_login_attempts()`
- Rate limiting adicional en middleware (5 req/min para auth endpoints)

## Hallazgos Remediados

| Severidad | Hallazgo | Archivo | Estado |
|-----------|---------|---------|--------|
| CRÍTICA | Anon key (pública) con lectura/escritura de `users` (password_hash, role), `push_tokens`, DMs, `subscriptions`, borrado de `entries`, RPC `grant_founder_if_available` | `supabase/migrations/*` | Migración `20261014000002_rls_hardening.sql` escrita, **pendiente de aplicar** y de los cambios de cliente de `docs/RLS_VERIFICATION.md` §5.A |
| ALTA | XSS en templates HTML | `generate-image/route.ts` | Remediado — `escapeHtml()` aplicado a todos los templates |
| ALTA | Timing attack en comparación de secrets | 4 archivos de notifications/webhooks | Remediado — `safeCompare()` via `crypto.timingSafeEqual()` |
| MEDIA | `any` types (13 ocurrencias) | Varios | Remediado — 0 `any`, ESLint `no-explicit-any: error` |
| MEDIA | Console.log en producción (~342) | ~51 archivos | Remediado — Logger estructurado, ESLint `no-console: warn` |
| MEDIA | Rutas API sin Zod (12 de 14) | API routes | Remediado — Todas las rutas usan Zod `.safeParse()` |
| BAJA | CSP con unsafe-inline/unsafe-eval | next.config.ts | Aceptado (necesario para reCAPTCHA) |
