# Plan de QA para salir a producción — BESHY Whisper

Fecha: 2026-10-10 · Entorno de pruebas: **solo STG** (`staging.whisper.beshy.es`, DB aislada `ptrngcpsdyxdgcmkkruu`, Stripe en modo test).
PROD no se toca hasta que este plan esté verde y Carlos lo apruebe (ver `CLAUDE.md` → Deployment).

## Cómo leer esto

- **Bloque 0** prepara el terreno (medio día).
- **Bloques 1–3** son pagos: lo que más riesgo tiene y lo que decide si "estamos productivos".
- **Bloques 4–6** cubren el resto de la app (regresión del rediseño No Dopamine, crons, seguridad).
- **Bloque 7** es el go/no-go.
- Cada caso tiene un resultado esperado comprobable. Se marca ✅ / ❌ y, si falla, se abre un `bugfix/*`.

Severidad: **P0** bloquea producción · **P1** se arregla antes del lanzamiento público · **P2** puede ir después.

---

## Bloque 0 — Preparación

| # | Tarea | Por qué |
|---|---|---|
| 0.1 | Mergear `feature/no-dopamine-mode` a `main` (o decidir que no entra) y desplegar en STG ese `main` exacto | Probar lo que se va a lanzar, no una rama a medias. Hoy hay 20 commits fuera de `main` |
| 0.2 | `pnpm run test:run`, `pnpm run lint`, `pnpm run build`, `pnpm e2e` contra STG | Línea base. Si algo está rojo aquí, no se empieza |
| 0.3 | Crear 6 cuentas de prueba en STG: `qa-free`, `qa-plus`, `qa-pro`, `qa-founder`, `qa-trial`, `qa-admin` (+ 1 cuenta Google) | Cada una representa un estado de entitlement |
| 0.4 | Instalar Stripe CLI en el servidor y escuchar: `stripe listen --forward-to localhost:4001/api/webhooks/stripe` en paralelo al webhook real | Ver cada evento y reenviar (`stripe events resend`) sin tocar el dashboard |
| 0.5 | Crons en STG: hoy **no hay ninguno** (solo PROD tiene `cron-reminders`). Programar en el crontab de `beshy` contra `:4001` con el `CRON_SECRET` de STG: `notifications/cron-reminders`, `cron/check-badges`, `initiatives/cron-stats` | Sin esto, recordatorios, insignias y stats nunca se han probado en STG |
| 0.6 | Plantilla de registro de resultados (esta misma tabla, copiada, con columna ✅/❌ y enlace al bug) | Trazabilidad |

Tarjetas de test de Stripe que se usan abajo:

| Tarjeta | Comportamiento |
|---|---|
| `4242 4242 4242 4242` | Pago correcto |
| `4000 0025 0000 3155` | Pide 3DS (SCA, habitual en España) |
| `4000 0000 0000 9995` | Rechazada (fondos insuficientes) |
| `4000 0000 0000 0341` | Se guarda bien pero **falla al renovar** → `invoice.payment_failed` |

---

## Bloque 1 — Pagos: ciclo de vida de la suscripción (P0)

Ya se verificó por API el 2026-10-09 (PLAN_MVP §15). Ahora se repite **desde navegador real, en móvil y escritorio**, que es lo que falta.

| # | Caso | Resultado esperado |
|---|---|---|
| 1.1 | `qa-free` en `/precios` → Plus mensual → Checkout con `4242` | Vuelve a `/precios?checkout=success`; en ≤ 1 min la sesión muestra Plus sin cerrar sesión; fila en `subscriptions` con `status=active`; evento `subscribed` en `product_events` |
| 1.2 | Los 6 precios (Plus/Pro × mensual/6m/anual) | Cada uno abre Checkout con el importe IVA incluido de `src/lib/pricing.ts`; importe en `/precios` = importe en Stripe = importe en la factura |
| 1.3 | Pago con `4000 0025 0000 3155` (3DS) en móvil | El reto 3DS se completa y la suscripción queda activa |
| 1.4 | Pago con `9995` (rechazo) | Mensaje de error en Checkout, **no** se crea suscripción, el usuario sigue en Free |
| 1.5 | Cancelar en Checkout (botón atrás) | Vuelve a `/precios?checkout=cancelled`, sin cambios en DB |
| 1.6 | Usuario no logueado pulsa "Suscribirse" | Va a login y, tras login, vuelve al checkout del plan elegido (bug del bucle corregido en `c90205c`: verificar) |
| 1.7 | Usuario ya suscrito intenta otro checkout | Se le manda al portal, no se crea una segunda suscripción (`LIVE_SUBSCRIPTION_STATUSES`) |
| 1.8 | Portal: cambio Plus → Pro | Prorrateo correcto en Stripe; la app pasa a Pro (plan deducido del precio, `billing-plans.ts`) |
| 1.9 | Portal: cambio Pro → Plus y anual → mensual | La app refleja el plan nuevo en el momento que Stripe lo aplica |
| 1.10 | Portal: baja al final del periodo | `cancel_at_period_end=true`; sigue con acceso hasta `current_period_end`; la UI lo dice |
| 1.11 | Fin de periodo tras baja (usar **Stripe Test Clock** para avanzar el tiempo) | `customer.subscription.deleted` → plan `free`; los datos del usuario (hábitos > 3, manifestaciones) **no se borran**, solo se bloquea crear más |
| 1.12 | Renovación correcta (Test Clock, `4242`) | `invoice.paid`; `current_period_end` avanza; sin cambios de plan |
| 1.13 | Renovación fallida (Test Clock, `0341`) | `invoice.payment_failed` → `past_due`, mantiene acceso durante los reintentos; tras agotar reintentos → `canceled` → `free` |
| 1.14 | Actualizar tarjeta en el portal estando `past_due` | El reintento cobra y vuelve a `active` |
| 1.15 | Reembolso total desde el dashboard | `charge.refunded` procesado; si hay afiliado, clawback (ver 3.x) |
| 1.16 | Métodos de pago no-tarjeta activados (PayPal, SEPA, Bizum, Klarna…) | Decidir cuáles se ofrecen de verdad. **SEPA y Klarna confirman con días de retraso**: o se prueban (estado `incomplete`/`processing` bien manejado) o se desactivan. Recomendación: dejar tarjeta + Apple/Google Pay + PayPal para el lanzamiento |

---

## Bloque 2 — Pagos: robustez del webhook y entitlements (P0)

| # | Caso | Resultado esperado |
|---|---|---|
| 2.1 | Reenviar el mismo evento (`stripe events resend evt_…`) | Idempotente: `stripe_events` lo descarta, nada se duplica (ni comisiones) |
| 2.2 | Eventos fuera de orden (`subscription.updated` antes que `checkout.session.completed`) | Estado final correcto |
| 2.3 | POST al webhook sin firma / firma inválida / body alterado | 400, no toca DB, no filtra detalles |
| 2.4 | Webhook caído 5 min (parar STG) y volver | Stripe reintenta y el estado converge; nada se pierde |
| 2.5 | Precio sin `plan_code` en metadata ni en `plans` | No concede plan de pago (fix `72dce7a`) y queda en el logger/Sentry |
| 2.6 | Gating **en servidor**, por plan: hábitos (3 en Free), manifestaciones (1 en Free), PDF (Plus+) | 403 + evento `paywall_viewed` llamando a la API directamente con `curl` y la cookie de `qa-free`, no solo desde la UI |
| 2.7 | Mismo gating con `qa-plus`, `qa-pro`, `qa-founder`, `qa-trial` | Pasa |
| 2.8 | Refresco de sesión tras pagar | El JWT recoge `plan` nuevo (via `refreshEntitlements` o los 15 min de refetch) sin logout. Medir cuánto tarda |
| 2.9 | Bajada de plan con más hábitos/manifestaciones que el límite nuevo | No se pierden datos; se explica en la UI qué queda bloqueado |
| 2.10 | Gating pendiente de decisión: timer de foco, crear iniciativas (Pro), resumen semanal | **Decidir antes de lanzar**: o se implementan o se quitan de `/precios`. Hoy `/precios` vende cosas que el servidor no restringe ni, en algún caso, existen → riesgo de publicidad engañosa (P0 legal) |

---

## Bloque 3 — Trial, fundadores y afiliados (P0/P1)

| # | Caso | Resultado esperado |
|---|---|---|
| 3.1 | Usuario nuevo publica su primer whisper con cupo de fundadores libre | Fila en `founders` con su posición; plan `pro` de por vida; evento `founder_granted` |
| 3.2 | Carrera: 2 usuarios activan a la vez con 1 plaza libre (script con 2 peticiones concurrentes) | Solo uno es fundador; el otro entra en trial (`grant_founder_if_available` con `FOR UPDATE`) |
| 3.3 | Cupo agotado → primer whisper | Trial Pro de `trial_days` días, sin tarjeta; evento `trial_started` |
| 3.4 | Trial expirado (bajar `trial_end` a ayer en DB) | Cae a Free sin cobrar nada. **Gap conocido**: `trial_expired` no se emite y no hay aviso de "tu prueba termina" (día 11/14) → P1 |
| 3.5 | Admin → Config: cambiar `founders_cap`, `founders_enabled`, `trial_days` | Efecto inmediato; `/precios` muestra las plazas reales (verificar que el banner ya no es el placeholder de Fase 4) |
| 3.6 | Fundador intenta suscribirse | No se le cobra o se le explica que ya es Pro |
| 3.7 | Referido de usuario: `?ref=CODE` → registro → primer whisper | Cookie `bsy_ref` firmada; atribución en `referrals`; el que invita recibe 1 mes de Plus (`referral_rewards`) |
| 3.8 | Autorreferido, código inactivo, segunda atribución, cookie manipulada | Rechazados todos |
| 3.9 | Tope 6 meses/año de recompensa | El 7.º no suma |
| 3.10 | Afiliado: `?ref=CODE` con promotion code → checkout | Descuento aplicado en Checkout; `ref_code` en metadata; conversión marcada |
| 3.11 | `invoice.paid` de referido de afiliado | Comisión = % sobre `total_excluding_tax`; solo 12 primeros meses; idempotente por factura |
| 3.12 | Reembolso de una factura con comisión | Clawback proporcional |
| 3.13 | Admin → Afiliados → CSV mensual | Cuadra con Stripe; celdas que empiezan por `=`,`+`,`-`,`@` neutralizadas |
| 3.14 | `/invitar` desde el perfil | Enlace personal, meses regalados y panel de afiliado correctos |

---

## Bloque 4 — Regresión funcional del resto de la app (P0/P1)

Prioridad: lo que más usa la gente primero. Hacerlo en 375 px (móvil, PWA instalada) y 1280 px. El rediseño No Dopamine tocó casi todas las pantallas, así que esto no es opcional.

| Área | Casos clave |
|---|---|
| Auth | Registro con credenciales + reCAPTCHA, login Google (**con cliente OAuth propio de STG/dominio nuevo**, hoy aún usa el de PROD), logout, sesión caducada, modo invitado, `NameInputModal` |
| Whispers | Crear DÍA y NOCHE (ventanas horarias), modo guiado mañana/noche, privado/público, duplicado bloqueado, borrar, cierre peak-end tras publicar, tarjeta de reflexión de noche desde 18:00 |
| Feed | Carga, fin del feed ("has llegado al final"), like/unlike, repost, realtime (2 navegadores), contadores ocultos según No Dopamine |
| Social | Seguir/dejar de seguir, perfil ajeno, búsqueda, DMs solo con follow mutuo (y bloqueados si no lo hay) |
| Perfil | Foto (compresión WebP), bio, racha silenciosa con día de gracia, calendario de actividad, preferencias de notificación y franja de recordatorio |
| Hábitos | Wizard con "después de… / haré…" obligatorio, daily/weekly, check, niveles, insignias 21d/90d, partners, límite por plan |
| Objetivos, manifestaciones, timer | CRUD y límites por plan |
| Iniciativas y retos | Unirse, chat, check-ins, stats; crear reto (admin) |
| Export | Imagen (Puppeteer en el servidor: verificar que Chromium arranca en el host) y PDF (Plus+) |
| PWA / offline | Instalar, banner offline, fallback, actualización del service worker sin quedarse con versión vieja |
| Landing y legal | `/`, `/precios`, `/legal/*` (quitar banner de borrador **solo** tras revisión legal), banner de cookies bloquea GA hasta aceptar |
| Admin | Validación, Config, Suscripciones, Afiliados, moderación; un usuario no-admin recibe 403 en todas las `/api/admin/*` |

Ampliar `e2e/` (Playwright) con: checkout feliz con `4242` en Stripe Checkout, gating Free → 403, y portal. Así esto no hay que repetirlo a mano en cada release.

---

## Bloque 5 — Notificaciones y crons (P1)

| # | Caso | Resultado esperado |
|---|---|---|
| 5.1 | Push extremo a extremo: activar temporalmente `PUSH_ENABLED=true` en STG **solo** con las cuentas QA (la DB de STG ya está aislada, no hay usuarios reales) | Llega el push en Android (Chrome) e iOS (PWA instalada ≥ 16.4) |
| 5.2 | `cron-reminders` con cada franja (mañana/tarde/noche) | Como máximo 1 recordatorio al día, solo si falta el whisper de esa franja; respeta preferencias desactivadas |
| 5.3 | Notificaciones sociales (like, follow, DM, partner, iniciativa) | Llegan y se pueden desactivar una a una (`sendPushToUserIfEnabled`) |
| 5.4 | `check-badges` e `initiatives/cron-stats` | Sin errores en logs; resultados coherentes en DB |
| 5.5 | Volver a `PUSH_ENABLED=false` al terminar | Verificado en `pm2 jlist` |

---

## Bloque 6 — Seguridad, legal y operación (P0)

| # | Caso |
|---|---|
| 6.1 | IDOR: con `qa-free`, intentar editar/borrar whisper, hábito, manifestación y suscripción de `qa-plus` vía API → 403 |
| 6.2 | `/api/billing/*` sin sesión → 401; con body inválido → 400 sin detalles internos |
| 6.3 | Rate limiting de `middleware.ts` en login y checkout |
| 6.4 | Cabeceras CSP/HSTS en STG; que la CSP permita `js.stripe.com` / `checkout.stripe.com` y no rompa el redirect |
| 6.5 | `/security-review` y `/code-review` sobre el diff `main` actual vs lo que corre en PROD |
| 6.6 | **Legal (bloqueante para cobrar)**: botón "Suscribirse con obligación de pago"; casilla de inicio inmediato del servicio y renuncia al desistimiento (hoy el checkout **no** usa `consent_collection` ni `custom_text`); aviso ≥ 15 días antes de renovar (Ley 10/2025; hoy no existe); textos legales revisados; aviso legal con NIF y domicilio |
| 6.7 | **Fiscal**: decidir Managed Payments vs Stripe Tax con el gestor; hoy `automatic_tax` está desactivado → con cliente UE fuera de España el IVA sería incorrecto |
| 6.8 | Rotar `sk_test_` (se pasó por chat) y, en PROD, las VAPID (incidente Fase 0). El `CRON_SECRET` de PROD está en claro en el crontab de `beshy`: mover a un fichero con permisos 600 |
| 6.9 | Sentry recibe errores con `environment=staging`; logs de PM2 limpios durante toda la ronda |
| 6.10 | Backup: `pnpm backup:pg` de PROD y **restaurar en un proyecto de prueba** (un backup no probado no cuenta) |
| 6.11 | Carga ligera: 50 usuarios concurrentes en feed + crear whisper (k6 o autocannon) contra STG; vigilar RSS del proceso (hoy ~300 MB) y límite de memoria de PM2 |

---

## Bloque 7 — Go / No-go

**"Productivo" = todo esto en verde:**

1. Bloques 1, 2 y 6.6–6.7 al 100 %, desde navegador real, móvil y escritorio.
2. Ningún P0 abierto en bloques 3–6.
3. Lo que vende `/precios` coincide exactamente con lo que el servidor concede (2.10).
4. Tests, lint, build y e2e verdes en el commit que se va a desplegar.
5. Checklist de Fase 7 del plan MVP preparado: migraciones `20260909*` y `20260923000001-3` revisadas para PROD, Stripe **live** (productos, precios, webhook live, portal), OAuth/reCAPTCHA/VAPID del dominio definitivo, backup previo, plan de rollback (`git checkout` al commit actual de PROD + `pm2 reload`).
6. Aprobación explícita de Carlos.

**"Casi productivo"** (beta cerrada de pago con 25–60 personas) se puede abrir con 1 + 2 + 6.6 resueltos aunque falten P1 (aviso de fin de trial, `trial_expired`, carga).

---

## Orden recomendado y estimación

| Día | Trabajo |
|---|---|
| 1 | Bloque 0 + decisiones de producto de 2.10 y métodos de pago de 1.16 |
| 2 | Bloque 1 completo (navegador + Test Clocks) |
| 3 | Bloques 2 y 3 |
| 4 | Bloque 4 (regresión) + ampliar e2e |
| 5 | Bloques 5 y 6, triaje de bugs |
| 6+ | Arreglar P0, repetir lo que falló, go/no-go |

Lo de 6.6/6.7 (legal y fiscal) depende del gestor: conviene pedir cita ya, porque es lo único del plan que no depende de nosotros.
