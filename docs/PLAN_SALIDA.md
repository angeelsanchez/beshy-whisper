# Plan de salida a producción — BESHY Whisper

Fecha: 2026-10-14 · Rama: `feature/launch-readiness` (sale de `feature/no-dopamine-mode`) · Entorno de pruebas: solo STG.
PROD no se toca sin aprobación explícita de Carlos (`CLAUDE.md` → Deployment).

---

## 1. Objetivo y criterio de "productivo"

**Objetivo:** cobrar Plus/Pro en `whisper.beshy.es` con Stripe live, sin vender nada que el servidor no conceda y cumpliendo la normativa de consumo española.

**Go (todo en verde)**, versión actualizada del Bloque 7 de `PLAN_QA_PRODUCCION.md`:

1. Bloques 1 y 2 del plan QA al 100 % desde navegador real, en móvil y en escritorio, con Test Clocks para renovación, fallo de pago y fin de trial.
2. Ningún P0 de la auditoría abierto. En concreto: con la anon key (curl) no se puede leer `users.password_hash`/`email`, ni escribir en `users`, `subscriptions` o `app_config`. Una cabecera `X-Forwarded-For` falsa no evita el rate limit. Si falla la DB, el webhook devuelve 500.
3. `/precios` = lo que el servidor hace cumplir, celda por celda (§3). El contador de fundadores lee la DB.
4. Legal operativo: checkbox de Términos en Checkout funcionando en **live**, aviso de renovación con ≥ 15 días (Ley 10/2025), borrado de cuenta, textos legales sin `[PENDIENTE]`, con NIF y domicilio, revisados.
5. Fiscal decidido con el gestor: Managed Payments o Stripe Tax + OSS.
6. Tests, lint, build y e2e en verde en el commit exacto que se despliega.
7. Migraciones de §6 aplicadas en PROD tras un backup **restaurado y probado**. Stripe live configurado (productos, precios, webhook, portal) y `sk_test_` rotada. Crons programados. Plan de rollback escrito.
8. Aprobación explícita de Carlos.

**Beta cerrada de pago (25–60 personas):** con el Bloque 1 y los puntos 2 y 4, aunque falten P1.

---

## 2. Qué aprendemos de la ficha de producto de BBVA TPV Virtual

La ficha devolvió 403; lo verificado (web pública y bases legales): tarifa variable desde 0,40 % sin permanencia o bono mensual por tramos, alta 100 €, prueba sin coste hasta fin de mes. Los rótulos exactos y los canales no están verificados. El formato sirve como plantilla:

| Bloque de la ficha | Cómo lo copia `/precios` | Cómo lo recogen los T&C |
|---|---|---|
| **Por defecto / Opcional** | Matriz con tres valores, sin asteriscos: **Incluido / Limitado (con número) / No** | Anexo "Funciones por plan" idéntico a la matriz, con la fecha de la versión |
| **Modalidades** | Una línea por intervalo: mensual, 6 meses, anual y fundador | Duración, renovación automática y momento del cobro de cada modalidad |
| **Condiciones económicas por tramos** | Precio total con IVA en primer plano y equivalente mensual en segundo ("39,99 €/año, equivale a 3,33 €/mes, en un único pago") | Precio final con IVA incluido; regla de los 30 días (Omnibus) si se anuncia una rebaja |
| **Periodo de prueba** | "14 días de Pro, sin tarjeta, no se convierte en pago" | Fecha de fin, una prueba por persona, qué pasa al terminar: se baja a Base y no se borra nada |
| **Otros costes** | "Ninguno. IVA incluido. Sin cobros por usar la app" | Sin comisiones adicionales; reembolso proporcional si se desiste |
| **Canales** | Gestionar o cancelar desde Perfil → Suscripción (portal), email de soporte | Cómo cancelar (un clic, sin llamadas), cómo desistir, email de contacto |
| **Disclaimer** | "Información precontractual. Condiciones completas en los Términos. Precios vigentes a {fecha}" | Versión y fecha de los Términos; la versión aceptada queda en la sesión de Checkout |

Añadimos un bloque **"Si bajas de plan"**: los datos se conservan, lo que supera el límite queda en solo lectura y nada se borra.

---

## 3. Matriz de planes

### 3.1 Hoy (lo que el servidor hace cumplir; es lo que puede anunciar `/precios`)

| Función | Base 0 € | Plus | Pro | Dónde se aplica |
|---|---|---|---|---|
| Whispers día/noche, modo guiado, feed, likes, reposts, follows, DMs, búsqueda | Incluido | Incluido | Incluido | — |
| Racha silenciosa + día de gracia, objetivos, timer, insignias, referidos | Incluido | Incluido | Incluido | — |
| Hábitos activos | 3 | Ilimitado (techo técnico 20) | Ilimitado (20) | `POST /api/habits`. Reactivar por `PATCH`: en curso |
| Manifestaciones activas | 1 | Ilimitado | Ilimitado | `POST /api/manifestations`. `PATCH`: en curso |
| Export imagen | Con marca de agua | Sin marca | Sin marca | `POST /api/generate-image` |
| Export PDF | No | Incluido | Incluido | `POST /api/generate-pdf` |
| Crear iniciativas | No | No | Incluido (sin tope numérico todavía) | `POST /api/initiatives` |
| Unirse a iniciativas, retos admin | Incluido | Incluido | Incluido | Sin límite |

Precios (IVA incl.): Plus 5,99/29,99/39,99 €; Pro 9,99/49,99/69,99 € (mes/6 m/año), dentro del rango de mercado; no se suben. Trial 14 días de Pro sin tarjeta. 25 fundadores, Pro de por vida.

### 3.2 Próximos diferenciadores (propuesta; se anuncian cuando estén en el servidor)

| Diferenciador | Base | Plus | Pro | Esfuerzo | Nota |
|---|---|---|---|---|---|
| Ventana de estadísticas | 30 días | 12 meses | Histórico | 1,5–2 d | Hay que pasar `useStats`/`useActivityData` de anon directo a una ruta API (el endurecimiento de RLS empuja en esa dirección) |
| Partners de accountability | 1 | 3 | 10 | 0,5 d | Recuento en `habits/links/request` y `respond` |
| Unirse a iniciativas | 1 activa | Ilimitado | Ilimitado | 0,5 d | `initiatives/[id]/join` |
| Crear iniciativas | 0 | 0 | 3 propias, 20 miembros cada una | 0,5–1 d | Recuento en `POST initiatives` + tope en `join` |
| Preguntas guiadas personalizadas | — | — | Incluido | 2–3 d | Tabla nueva + UI del modo guiado (es la línea de pago de 5MJ y Stoic) |
| Informe mensual | — | — | Incluido | 3–4 d | Agregaciones SQL + plantilla imagen/PDF + cron. Sin IA |

### 3.3 No cobrar nunca

Escribir whispers. Racha y día de gracia. Feed, likes, follows, reposts y DMs. Modo guiado básico. Insignias 21d/90d. Timer. Referidos. Participar en retos. Exportar los propios datos (RGPD). Tampoco: gamificación comprable, anuncios, contadores de "te quedan X" ni cupones de retención que dificulten la baja.

---

## 4. Estado de ejecución (auditoría del 2026-10-14)

**Ya en la rama:** marca de agua por plan, creación de iniciativas solo Pro, Checkout con `consent_collection` + `custom_text` (verificado contra la cuenta de test), features de `/precios` limitadas a lo que se hace cumplir y migración `20261014000001` (`users.default_post_privacy`).

| # | Ítem | Estado | Fichero(s) |
|---|---|---|---|
| P0-1 | RLS permisiva en `users`/`push_tokens`/`entries`… | En curso (agente RLS) | migración `20261014…` + `docs/SECURITY.md`, `docs/DATABASE.md` |
| P0-2 | 19 tablas sin RLS (`subscriptions`, `app_config`…) | En curso (agente RLS) | ídem |
| P0-3 | IP del cliente desde XFF | En curso (agente API) | `src/middleware.ts`, `auth.ts`, `auth-lockout.ts` |
| P0-4 | `send-like` abierta | En curso: ruta eliminada | `api/notifications/send-like/` |
| P0-5 | Webhook con rate limit | En curso: exento | `src/middleware.ts` |
| P0-6 | 200 con fallo de DB | En curso (agente webhook): 500 | `api/webhooks/stripe/route.ts` |
| P0-7 | Eventos fuera de orden | En curso (agente webhook) | ídem |
| P0-8a | Legal con `[PENDIENTE]` | **Pendiente: Carlos + revisión legal** | `src/app/legal/*`, `DraftBanner.tsx` |
| P0-8b | Borrado de cuenta | En curso (agente cuenta): endpoint + UI + migración | `api/user/account`, perfil |
| P0-8c | Contador de fundadores falso | En curso (agente precios): API real | `FoundersBanner.tsx`, `pricing.ts` |
| P0-9a | `consent_collection` + aviso de obligación de pago | Hecho | `api/billing/checkout/route.ts` |
| P0-9b | URL de Términos en el dashboard de Stripe (test y live) | **Pendiente: Carlos** | Stripe → Public details |
| P0-9c | Tax / Managed Payments | **Pendiente: gestor** | — |
| P1-1 | Dedup no atómico | En curso (agente webhook) | `webhooks/stripe` |
| P1-2 | `invoice.paid` antes de `checkout.completed`: comisión perdida | Pendiente | `webhooks/stripe`, `referrals.ts` |
| P1-3 | Mapeo `unpaid`/`incomplete` | En curso (agente webhook) | `webhooks/stripe` |
| P1-4 | Customer duplicado / doble suscripción | Pendiente | `api/billing/checkout` |
| P1-5 | Suscripción sin `metadata.user_id` | Pendiente | `webhooks/stripe` |
| P1-6 | Gating vs `/precios` | Hecho (copy honesto). Bypass por `PATCH`: en curso. Resto: §3.2 | `pricing.ts`, `habits/[id]`, `manifestations/[id]` |
| P1-7 | Refresco del JWT tras pagar, un solo intento | Pendiente | `CheckoutStatusBanner.tsx` |
| P1-8 | Portal visible sin customer; perfil sin enlace a billing | Pendiente | `PlanCta.tsx`, perfil |
| P1-9 | Crons sin programar (STG nada, PROD solo recordatorios) | Código de crons de trial/renovación: en curso. Crontab: **pendiente (ops)** | crontab de `beshy` |
| P1-10 | `generate-image` sin límite | En curso: rate limit. Semáforo de Chromium: pendiente | `middleware.ts`, `generate-image` |
| P1-11 | Backup roto | Pendiente | `scripts/backup-pg.js` |
| P1-12 | Carrera en `generateBeshyId` | Pendiente | `auth.ts` |
| P1-13 | Playwright no apunta a STG | Pendiente | `playwright.config.ts`, `e2e/` |
| P1-14 | `trial_days` ignorado; `trial_expired` nunca se emite | Cron de expiración (Ley 10/2025): en curso. Leer `trial_days` de `app_config`: pendiente, verificar | `entitlements.ts`, `posts/create` |
| P1-15 | `sendPushToUser` sin preferencias; like-notification sin Zod | Pendiente | `notifications/send`, `webhooks/like-notification` |
| P2 | `health` expone memoria; límite de PATCH | En curso (agente API) | `api/health` |

---

## 5. Checklist legal y fiscal (fuera del código, Carlos)

**Dashboard de Stripe (test y live, por separado):**
- [ ] Settings → Public details: URL de Términos (y Privacidad). Sin ella, `consent_collection.terms_of_service='required'` hace fallar el Checkout.
- [ ] Billing → Subscriptions and emails: activar los emails de renovación y los recibos. Poner **Upcoming renewal events** a 15 días, o a 16–20 si el rango lo admite (no está verificado). Suscribir el webhook a `invoice.upcoming`. Aun así, enviamos nuestro propio aviso: el de Stripe no cubre el plan de 6 meses ni las consecuencias de no cancelar.
- [ ] Customer Portal: cancelar ON al final del periodo, **motivo de baja opcional**, cupones de retención OFF.
- [ ] Prices con `tax_behavior: inclusive`. Dejar solo tarjeta + Apple/Google Pay + PayPal (SEPA y Klarna confirman con días de retraso).
- [ ] Rotar `sk_test_`. Crear en live los productos, precios, webhook y portal.

**Gestor:**
- [ ] Managed Payments (Stripe es merchant of record; ~+3,5 %, no verificado; solo Checkout) **o** Stripe Tax + alta en OSS (modelo 369) como vendedor propio.
- [ ] Epígrafe de IAE y modelos 303/390/130.
- [ ] Verifactu: obligatorio para autónomos el **1-7-2027**. Los recibos de Stripe no son registros Verifactu.
- [ ] Afiliados: base de la comisión (con o sin fees), retención de IRPF, modelos 111/190.
- [ ] Preaviso de 15 días en el plan mensual: confirmar si basta con un contrato indefinido con baja libre.
- [ ] Opinión sobre el rótulo "Suscribirse" frente al art. 98.2 TRLGDCU. Mitigación actual: `custom_text.submit`.

**Textos legales:**
- [ ] Aviso legal con NIF, domicilio y email (art. 10 LSSI). Rellenar los `[PENDIENTE]`, incluida la región de Supabase.
- [ ] Términos: renovación, trial, desistimiento con reembolso proporcional y procedimiento para desistir. Privacidad: borrado real de la cuenta y encargados (Stripe, Supabase, Sentry).
- [ ] Cookies: "Rechazar" al mismo nivel que "Aceptar" y nada de analítica (Clarity/GA) antes de aceptar.
- [ ] Edad: checkbox no premarcado "tengo 16 años o más" al registrarse (la LOPDGDD dice 14; el proyecto de LO de menores, 16). 18+ para contratar, salvo que el abogado diga otra cosa.
- [ ] Quitar `DraftBanner` solo después de la revisión.

---

## 6. Migraciones pendientes

Las sesiones de esta herramienta **no tienen acceso de gestión** al proyecto Supabase de STG (`ptrngcpsdyxdgcmkkruu`) ni al de PROD. Carlos las aplica en el **SQL Editor**, una a una y en este orden (orden de nombre de fichero).

| Orden | Migración | STG | PROD |
|---|---|---|---|
| 1 | `20260909000001_document_notifications_table` | Aplicada | Pendiente |
| 2 | `20260909000002_document_reposts_table` | Aplicada | Pendiente |
| 3 | `20260909000003_document_challenges_system` | Aplicada | Pendiente |
| 4 | `20260909000004_habit_badges` (la tabla **no existe** en PROD) | Aplicada | Pendiente |
| 5 | `20260909000005_mvp_billing_foundation` (con el fix de `"position"`) | Aplicada | Pendiente |
| 6 | `20260923000001_habit_implementation_intention` | Aplicada | Pendiente |
| 7 | `20260923000002_reminder_slot` | Aplicada | Pendiente |
| 8 | `20260923000003_affiliates_and_referrals` | Aplicada | Pendiente |
| 9 | `20261014000001_users_default_post_privacy` | Pendiente | Pendiente |
| 10–13 | `20261014000002`–`000005`: endurecimiento de RLS, trial/renovación, borrado de cuenta (la numeración final la fija el merge de los agentes; confirmar con `ls supabase/migrations`) | Pendiente | Pendiente |

Reglas:
- **STG primero.** Aplicar 9–13 y pasar el Bloque 4: la migración de RLS revoca permisos a `anon` y el cliente lee con anon (`PostContext`, `Feed`, realtime, `useStats`, `useOnThisDay`).
- **PROD:** backup (`pg_dump` vía pooler con `postgres:17`) → restaurar en un proyecto de prueba → aplicar 1–13 en ventana de bajo tráfico → `pm2 reload`. Todo es aditivo salvo RLS, que va la última y ya probada en STG.
- Fuera de esta lista: el schema drift (`users.role`, `notification_preferences`, `entries.mood/is_private/edited` sin migración). Antes de PROD, versionar un `…_baseline.sql` con `pg_dump --schema-only`.

---

## 7. Plan de los próximos días

Al integrar los seis agentes se desbloquean webhook y seguridad, así que suben en el orden.

| Día | Trabajo |
|---|---|
| 1 | Integrar los 6 agentes: tests, lint, build y despliegue en STG. **Bloque 0**: migraciones 9–13 en STG (Carlos), cuentas QA, Stripe CLI, crons en STG (`cron-reminders`, `check-badges`, `initiatives/cron-stats` y los nuevos de trial y renovación) contra `:4001`. URL de Términos en Stripe test |
| 2 | **Bloque 6** (lo nuevo): sondas con la anon key antes y después de RLS, XFF falso, `send-like` → 404, IDOR, cabeceras. **Bloque 2**: reenvío de eventos, fuera de orden, DB caída → 500 y reintento, gating por `curl` incluido `PATCH` de reactivación |
| 3 | **Bloque 1** en navegador (móvil y escritorio): checkbox de Términos, 3DS, rechazo, portal. Test Clocks: renovación, `0341`, baja al final del periodo, aviso de renovación a 15 días |
| 4 | **Bloque 3**: fundadores (carrera y contador real), trial con expiración vía cron, referidos y afiliados. **Bloque 4**: regresión con foco en las lecturas anon tras RLS |
| 5 | **Bloque 5** (push con `PUSH_ENABLED=true` solo con cuentas QA, y apagarlo después). Borrado de cuenta de extremo a extremo (cancela Stripe, borra avatar y datos). e2e |
| 6+ | Arreglar lo que falle, cerrar los P1 del día (P1-4, P1-7, P1-8), backup y restauración, preparar PROD, go/no-go |

**Specs e2e que hay que añadir** (requisito previo: `BASE_URL` por variable de entorno y sin `webServer` cuando se apunta a STG):
1. Checkout correcto con `4242` en la página alojada de Stripe, con el checkbox de Términos, y vuelta con plan Plus.
2. Cancelación en Checkout → sin cambios.
3. Gating de `qa-free`: 403 en el 4.º hábito, en el PDF, al crear una iniciativa y al reactivar por `PATCH`.
4. El portal abre para un suscriptor y está oculto sin customer.
5. `/precios`: la matriz coincide con `pricing.ts` y el contador de fundadores con la DB.
6. Borrado de cuenta.
7. Sonda RLS con la anon key. Puede ir como script de Vitest en vez de e2e.

---

## 8. Riesgos abiertos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| La migración de RLS rompe lecturas anon del cliente (feed, realtime, stats) | Alto: la app se queda sin datos | Solo STG primero, Bloque 4 completo y rollback SQL preparado |
| PROD lleva meses sin las migraciones de 2026-09 y tiene schema drift | Alto en el despliegue | Baseline + backup restaurado + ventana de mantenimiento |
| Legal y fiscal dependen de terceros (gestor, abogado) | Bloquea cobrar | Pedir cita ya; beta cerrada mientras tanto |
| El rótulo "Suscribirse" no es "con obligación de pago" y Stripe no deja cambiarlo | Medio-bajo | `custom_text.submit`; si el abogado lo rechaza, Checkout con Elements (se pierde Managed Payments) |
| Rango de "Upcoming renewal events" sin verificar | Incumplir los 15 días | Aviso propio desde nuestro cron y registro de cada envío |
| Una sola instancia de PM2 (512 MB) + Chromium | OOM con export de imágenes | Rate limit (en curso) + semáforo |
| Conversión del trial sin tarjeta (≈18 % según datos B2B secundarios) | Ingresos bajos | Medir a 30 días; A/B con tarjeta en el 20 % del tráfico |
| Iniciativas creadas por usuarios (Pro) | Moderación y spam | Topes 3/20 (§3.2) y reporte al admin |
