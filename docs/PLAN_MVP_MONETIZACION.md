# Plan MVP de monetización — BESHY Whisper

Fecha: 2026-09-09 · Autor del plan: Claude (Fable) a partir del brief de Carlos · Estado: **borrador para aprobación**

> Regla nº 1 de este plan: **PROD (`whisper.beshy.es`) no se toca.** Todo se desarrolla en ramas y se despliega solo en STG. El paso a PROD es una fase propia (Fase 7) con su propio checklist y aprobación explícita.

---

## 0. Objetivo del MVP (lo que el brief pide, en una frase medible)

Relanzar BESHY Whisper como **"red social productiva, sin dopamina"** con un modelo de suscripción de 3 niveles y programa de afiliados, desplegado en STG, con el que en **8 semanas de beta cerrada** podamos responder con datos:

1. ¿Qué funciones se usan más/menos y cuáles gustan más? (uso por feature, retención D7/D30, encuestas en-app)
2. ¿La gente paga? (trial→pago, tier elegido, mensual vs anual)
3. ¿El enganche "sano" funciona? (rachas silenciosas mantenidas, hábitos que llegan a 66 días, sin subida de bajas por notificaciones)

Todo esto sirve además como caso de portfolio: producto digital propio, con base científica, legalmente impecable, escalable.

**Criterio de go/no-go a PROD** (Fase 7): ≥ 25 fundadores activados, trial→pago ≥ 20 %, retención D30 ≥ 25 %, 0 incidencias legales/fiscales abiertas.

---

## 1. Estado real del sistema (auditado 2026-09-09, no lo que dice CLAUDE.md)

| Área | Realidad |
|---|---|
| Deploy PROD | **PM2** (`beshy-whisper`, `next start -p 4000`, cwd `/home/beshy/beshy-whisper`, `.env.local`) + nginx + certbot. Podman/compose existe pero lleva 3 meses parado → CLAUDE.md está mal. |
| STG | Ya existe: `/home/beshy/beshy-whisper-staging`, PM2 `beshy-whisper-staging` en **:4001**, nginx `staging.whisper.beshy.es` **solo HTTP, sin cert**, DNS aún no resuelve. **Comparte Supabase, cliente OAuth Google y claves VAPID con PROD** → hoy STG puede escribir en la DB real y mandar push a usuarios reales. |
| Producto | Mucho mayor que lo documentado: whispers día/noche, feed, likes, reposts, follows, **DMs**, rachas, objetivos, hábitos (diario/semanal, plantillas, niveles, **insignias 21d/90d revocables**, partners), **iniciativas** (grupales, chat, stats), **retos** (admin), **manifestaciones**, timer, búsqueda, export imagen/PDF, 18 tipos de push, modo invitado, admin. |
| Monetización | **Nada.** Sin plan/tier/entitlement, sin tabla de config, sin referidos, sin eventos de producto, sin páginas de precios/legal. Único campo de autorización: `users.role` (`admin`). |
| Landing | Secciones Hero/Benefits/Features/Steps/Demo/LiveStats/FAQ/CTA. "100 % gratuito" hardcodeado en `HeroSection.tsx:195`, `CTASection.tsx:37`, `FAQ.tsx:56`, `StructuredData.tsx:45` + JSON-LD `offers.price: '0'`. BASE_URL `https://whisper.beshy.es` hardcodeada en 8 ficheros. Sin páginas legales. |
| DB | 6 tablas vivas sin migración en `supabase/migrations/` (`challenges`, `challenge_entries`, `habit_badges`, `reposts`, `notifications`, `conversations`). |
| Calidad | 1162 tests pasan, lint limpio. Sentry ok. GA4 opcional por env. |
| Repo | WIP sin commitear (sw.js v4 dedup push + `useNotifications` simplificado + `ecosystem.config.js`), 7 `.bak` de PM2 basura. Docs con 7 meses de deriva. |

---

## 2. Decisiones tomadas y pendientes

**Tomadas (Carlos, 2026-09-09):**
- Dominio nuevo de marca (comprado hoy) → será landing + app definitiva; STG colgará de él. PROD sigue en `whisper.beshy.es` hasta Fase 7.
- STG sigue con la **misma DB** de momento; proyecto Supabase separado cuando haga falta (ver gate en §3).
- Pasarela: investigación profunda hecha (§6) → recomendación Stripe Managed Payments; **Carlos confirma**.
- Fundadores: los **25 primeros que activen tras el relanzamiento**, antiguos o nuevos.

**Pendientes (bloquean tareas concretas, no el arranque):**
- [ ] Nombre del dominio nuevo (Fase 0.4).
- [ ] Gestor: confirmar puntos marcados **[G]** en §7.
- [ ] Región del proyecto Supabase (RGPD: si no es UE → SCC).
- [ ] Aprobación de la parrilla de precios hipótesis (§5).

---

## 3. Reglas del juego (mientras STG comparte DB con PROD)

1. **Migraciones solo aditivas**: tablas nuevas, columnas nuevas nullable/con default. Nunca `DROP`, `ALTER TYPE`, `RENAME`, ni cambios de RLS sobre tablas existentes. Toda migración va a `supabase/migrations/` y se revisa antes de aplicar.
2. **STG no puede notificar a nadie real**: claves VAPID **nuevas** en STG + flag `PUSH_ENABLED=false` respetado en `src/lib/push-notify.ts`. `CRON_SECRET`, `INTERNAL_API_KEY`, `WEBHOOK_SECRET` distintos a PROD y ningún cron apuntando a STG.
3. **Stripe solo en modo test** en STG (claves `sk_test_`/`pk_test_`, webhook de test). Las claves live no existen en ningún `.env` hasta Fase 7.
4. **Cliente OAuth Google separado** para STG (redirect `https://staging.<dominio>/api/auth/callback/google`). reCAPTCHA: añadir dominio.
5. **Contenido de prueba**: hasta el gate, solo cuentas de Carlos/Ángel y whispers **privados**. Nada público de prueba en el feed real.
6. **GATE obligatorio → proyecto Supabase separado** antes de: (a) invitar a cualquier tester externo, (b) probar flujos que crean contenido público/DMs/iniciativas, (c) probar crons. Es decir, **antes de terminar la Fase 3**. Hasta entonces el DB compartido es aceptable.
7. STG `noindex`: `robots.ts` disallow-all + meta `noindex` cuando `NEXT_PUBLIC_APP_ENV=staging`. El dominio nuevo no debe indexarse antes del lanzamiento.
8. Ramas `feature/*` → PR → `main`. PROD **no hace `git pull`** hasta Fase 7 (el checkout de PROD se queda en el commit actual; documentarlo en el runbook).

---

## 4. Fases

Estimaciones para 1 dev a tiempo parcial + Ángel en negocio/legal. Cada fase tiene objetivo, tareas, entregable y criterio de salida. Tests obligatorios según CLAUDE.md (utils/lib 100 %, API/componentes/hooks 80 %).

### Fase 0 — Higiene y STG seguro (semana 1)
**Objetivo:** que STG sea un entorno donde equivocarse no cueste nada.

| # | Tarea | Notas |
|---|---|---|
| 0.1 | Cerrar el WIP: commitear sw.js v4 + `useNotifications` (encaja con el último commit) y `ecosystem.config.js`; borrar los 7 `.bak` | Revisar que `ecosystem.config.js` no lleve secretos |
| 0.2 | Volcar el schema real de PROD y crear migraciones para las 6 tablas huérfanas | Con `supabase db dump --schema-only` o MCP; sin datos |
| 0.3 | Env-driven: `NEXT_PUBLIC_APP_ENV`, `NEXT_PUBLIC_BASE_URL` centralizado en `src/lib/constants.ts` (sustituye 8 hardcodes), Supabase host en `next.config.ts` desde env, Sentry `environment` desde `APP_ENV` | Cambio pequeño, pero toca metadata/OG/sitemap: tests |
| 0.4 | Dominio nuevo: DNS `A` raíz + `staging.` → 147.189.175.230; certbot ambos; nginx `staging.<dominio>` → :4001 (dejar `staging.whisper.beshy.es` como alias) | Depende de propagación DNS |
| 0.5 | `.env.local` de STG: VAPID nuevo, `PUSH_ENABLED=false`, secretos de cron distintos, OAuth client nuevo, `NEXTAUTH_URL` nuevo | Nunca se commitea |
| 0.6 | `robots.ts`/`layout.tsx` noindex por `APP_ENV` | |
| 0.7 | Actualizar `CLAUDE.md` (deploy = PM2, inventario real de features, regla "PROD no se toca") y `docs/API.md`/`DATABASE.md` con lo que falta | Para que el siguiente Claude no vuelva a auditar desde cero |
| 0.8 | Runbook `docs/RUNBOOK_STG.md`: cómo desplegar a STG (`git pull` + `pnpm build` + `pm2 reload beshy-whisper-staging`), cómo NO desplegar a PROD | |

**Salida:** STG en HTTPS bajo el dominio nuevo, noindex, sin capacidad de tocar usuarios reales; tests verdes; docs al día.

### Fase 1 — Legal y negocio (semanas 1–3, en paralelo con Fase 0 y 2; la lleva Carlos/Ángel + gestor)
**Objetivo:** poder cobrar el primer euro sin ninguna duda legal.

| # | Tarea |
|---|---|
| 1.1 | Reunión con gestor con la lista **[G]** de §7: IAE, IVA/OSS, Verifactu, tributación de afiliados |
| 1.2 | Cuenta Stripe a nombre de Carlos (autónomo) → activar **Managed Payments** (ES elegible), código fiscal `txcd_10103000` |
| 1.3 | Redactar: Aviso legal (LSSI), Términos y condiciones (tiers, trial, renovación, cancelación, definición contractual de "fundador de por vida" y del cupo ampliable), Política de privacidad (RGPD/LOPDGDD, encargados: Supabase, Stripe, Sentry, analítica), Política de cookies. Plantilla base de un despacho o generador serio; revisión del gestor/abogado |
| 1.4 | DPA firmado con Supabase y Stripe; confirmar región del proyecto Supabase |
| 1.5 | Decidir diseño legal de afiliados (§6.3): influencers = autónomos con factura; usuarios = recompensa en especie |
| 1.6 | Aprobar parrilla de precios (§5) y duración de trial (14 días **sin tarjeta**, ver §5.3) |

**Salida:** documentos legales listos para publicarse; cuenta Stripe activa en test; decisiones de precios y afiliados cerradas.

### Fase 2 — Cimientos técnicos: planes, entitlements, Stripe (semanas 2–4)
**Objetivo:** que el código sepa qué puede hacer cada usuario y que Stripe sea la única fuente de verdad de pagos.

**Modelo de datos (aditivo):**
- `plans` (`id`, `code` free|plus|pro, `stripe_price_id_monthly/semiannual/annual`, `features` jsonb)
- `subscriptions` (`user_id`, `stripe_customer_id`, `stripe_subscription_id`, `plan_code`, `status`, `current_period_end`, `trial_end`, `cancel_at_period_end`)
- `entitlements` (vista o función `get_user_entitlements(user_id)` que combina suscripción + fundador + trial + overrides)
- `app_config` (`key`, `value` jsonb): `founders_cap: 25`, `founders_enabled`, `trial_days: 14`, flags de features. Editable desde admin.
- `founders` (`user_id`, `activated_at`, `position`): se asigna en la **activación** (login post-relanzamiento + primer whisper), transacción con `SELECT … FOR UPDATE` sobre el cap → sin condición de carrera.
- `product_events` (ver Fase 6) — se crea ya para instrumentar desde el primer día.

**Código:**
- `src/lib/entitlements.ts`: `getEntitlements(userId)`, `requireFeature(session, 'habits.unlimited')`. Se usa **en servidor** en cada ruta gateada (Zero Trust: el cliente solo oculta UI).
- JWT: añadir `plan` y `is_founder` a la sesión (refresco 15 min ya existente; tras webhook forzar `session.update()`).
- Stripe: `POST /api/billing/checkout` (Checkout Session, `customer_email`, `client_reference_id = user_id`, `allow_promotion_codes`), `POST /api/billing/portal`, `POST /api/webhooks/stripe` (firma verificada con `constructEvent`; eventos `checkout.session.completed`, `customer.subscription.created/updated/deleted`, `invoice.paid/payment_failed`; idempotencia por `event.id`).
- Trial sin tarjeta: al activar, `entitlements` concede Pro 14 días vía columna `trial_end` en `users`/`subscriptions`; al expirar, cae a Free. Email/push (si habilitado) a día 11 y día 14: "tu prueba termina, elige plan" — sin cobro automático.
- Admin: pestaña "Config" (cap fundadores, flags) y "Suscripciones" (lectura).

**Tests:** entitlements 100 %; webhook con fixtures de Stripe; race del cap de fundadores.

**Salida:** en STG, un usuario se activa, entra como fundador o en trial, puede pagar con tarjeta de test, cambiar/cancelar en portal, y el gating de features funciona en servidor.

### Fase 3 — Producto: enganche sano, no gamificado + tiering (semanas 4–7)
**Objetivo:** que la app "dé ganas de más" por diseño psicológico real, coherente con "sin dopamina", y que los tiers vendan profundidad, no el core.

**Cambios respaldados por evidencia (detalle en §8):**

| Cambio | Mecanismo | Sustituye a |
|---|---|---|
| Campo obligatorio "Si [situación], entonces [acción]" al crear hábito/objetivo; se muestra en el recordatorio | Implementation intentions (Gollwitzer, d=0,65) | — |
| Ancla contextual ("después de…") en el wizard; recordatorio ligado al ancla, no a la hora | Wood & Neal; Lally 2010 | recordatorio por reloj |
| **Racha silenciosa** con 1 día de gracia/semana; mensaje de ruptura con atribución externa + reparación | Silverman & Barasch 2023; "what-the-hell effect" | push "vas a perder tu racha" 15–18 h → copy reescrito u opt-in |
| Insignias 21d/90d → **hitos narrativos** ("30 días escribiendo como alguien que…"), sin icono, sin revocación; revocación → "pausa" | SDT competencia; identidad (Oyserman) | `habit_badges` revocables |
| Tarjeta "reflexión de noche sin terminar" fija arriba del feed hasta escribir | Zeigarnik / Masicampo & Baumeister | — |
| Cierre de sesión: tras publicar, una sola línea de un whisper pasado; nunca métricas | Peak-end (Kahneman) | — |
| Prompt semanal de gratitud (domingo noche, no diario) | Emmons & McCullough 2003 | — |
| Fresh start: sugerir retos/hábitos lunes, día 1, cumpleaños, tras retoma | Dai, Milkman & Riis 2014 | — |
| Resumen semanal "lo que has construido" con pasos concretos citados de whispers | Progress principle (Amabile) | — |
| Ritual mensual "releer 3 whispers: ¿qué cambió?" | Savoring (Bryant & Veroff) | amplía On This Day |
| Tope de notificaciones: el usuario elige **1 franja diaria**; digests semanales | Hedonic adaptation; tolerancia | 3 recordatorios diarios + hábitos + iniciativas |
| Feed que termina ("has llegado al final, escribe"); sin contadores en whispers privados | Anti-infinite scroll | — |

**Tiering sobre features reales** (propuesta, ver §5.1). Gating en servidor con `requireFeature`. UI: candado suave + "por qué" (nunca modal agresivo).

**Salida:** STG con tiers funcionando end-to-end y la nueva experiencia; **antes de cerrar la fase se ejecuta el GATE de §3.6** (proyecto Supabase separado) porque a partir de aquí entran testers.

### Fase 4 — Landing, SEO y reposicionamiento (semanas 5–7, paralelo con Fase 3)
**Objetivo:** una landing indexable en el dominio nuevo que venda "red social productiva, sin dopamina" y convierta a trial.

| # | Tarea |
|---|---|
| 4.1 | Nuevo mensaje: Hero (contraste explícito con apps de dopamina barata; "1 whisper por franja, sin scroll infinito, sin puntos"), sección "Ciencia detrás" (5 mecanismos con cita), sección social ("anónimo, pero acompañado"), prueba social real (LiveStats ya existe) |
| 4.2 | Página `/precios`: 3 tiers, toggle mensual/6 meses/anual, precios **IVA incluido**, trial 14 días sin tarjeta, bloque "Fundadores: quedan N de 25" leyendo `app_config` |
| 4.3 | Páginas `/legal/aviso-legal`, `/legal/terminos`, `/legal/privacidad`, `/legal/cookies`; banner de cookies con consentimiento previo (AEPD) que bloquea GA/Clarity hasta aceptar |
| 4.4 | Quitar "100 % gratuito" (4 ficheros + JSON-LD `offers` con los 3 precios), `sitemap.ts` con `/precios` y legales, OG/Twitter images nuevas, Search Console del dominio nuevo |
| 4.5 | Checkout: botón "Suscribirse con obligación de pago", casilla de inicio inmediato del servicio digital (desistimiento), resumen de renovación |
| 4.6 | Preparar (no ejecutar) plan de migración `whisper.beshy.es → <dominio>`: 301 por ruta, `metadataBase`, `NEXTAUTH_URL`, OAuth, VAPID (los push_tokens sobreviven, la suscripción es por origin → re-suscripción suave) |

**Salida:** landing completa en `staging.<dominio>` (noindex hasta Fase 7), Lighthouse ≥ 90 mobile, copy revisado por Ángel.

### Fase 5 — Afiliados y referidos (semanas 6–8)
**Objetivo:** dos programas, uno con dinero (influencers) y otro en especie (usuarios), ambos legalmente limpios.

**Datos:** `affiliates` (`user_id?`, `name`, `code`, `commission_pct` default 10, `is_business` bool, `iban_masked`, `status`), `referral_codes` (`code`, `owner_type` affiliate|user, `owner_id`, `reward`), `referrals` (`code`, `referred_user_id`, `attributed_at`, `converted_at`, `stripe_subscription_id`), `affiliate_payouts` (`affiliate_id`, `period`, `amount_net`, `status`, `invoice_ref`).

**Flujo:** link `?ref=CODE` → cookie first-party 30 días (httpOnly, firmada) → en activación se escribe `referrals`; en checkout se pasa `metadata.ref_code` y un Stripe **promotion code** ligado al afiliado (descuento al usuario, p. ej. −10 % primer periodo). Webhook `invoice.paid` → acumula comisión = 10 % del **neto** (importe sin IVA ni fees de Stripe).

**Pagos a influencers:** informe mensual desde admin → el influencer (autónomo/agencia) emite factura → transferencia manual. Sin Stripe Connect (no compatible con Managed Payments y sobredimensionado). Tope: comisión sobre los primeros 12 meses de cada referido.

**Referidos de usuarios:** 1 mes de Plus por amigo que **se activa** (no que se registra), máximo 6 meses/año; sin dinero → sin obligaciones informativas.

**Anti-abuso:** una atribución por usuario, no auto-referido (mismo email/IP/dispositivo), comisión solo sobre pagos efectivamente cobrados y no reembolsados (clawback en `charge.refunded`).

**Salida:** dashboard mínimo del afiliado (clics, activaciones, conversiones, comisión estimada), informe de pagos exportable, tests de atribución y clawback.

### Fase 6 — Instrumentación y validación (semanas 3–8, transversal; cierra el MVP)
**Objetivo:** responder las 3 preguntas de §0 con datos, no con sensaciones.

- **Eventos** (`product_events`: `user_id`, `name`, `props` jsonb, `ts`, `app_env`): `activated`, `whisper_created{franja,private}`, `habit_created{has_if_then}`, `habit_logged`, `streak_grace_used`, `initiative_joined`, `dm_sent`, `export_pdf`, `paywall_viewed{feature}`, `checkout_started{plan,interval}`, `subscribed`, `trial_expired`, `notification_slot_changed`, `founder_granted`. Helper `track()` servidor + cliente; **PostHog Cloud EU** (gratis hasta 1 M eventos, funnels, retención, flags, encuestas) o, si prefieres cero terceros, solo la tabla + consultas SQL en admin.
- **Encuestas en-app** (micro, 1 pregunta): METUX (autonomía/competencia/relación) a día 7 y 30; "¿qué feature echarías de menos?" al ver paywall; NPS a día 30; motivo al cancelar (portal + pregunta propia).
- **Dashboard admin "Validación"**: uso por feature (DAU por feature), retención D1/D7/D30, funnel activación→trial→pago, tier mix, notificaciones: entregadas vs bajas, hábitos que alcanzan 66 días.
- **Beta cerrada**: 30–60 personas (antiguos usuarios que "nos recuerdan" + red de Ángel/Carlos). Los 25 fundadores salen de aquí.

**Salida:** informe de validación a las 8 semanas con decisión go/no-go y backlog priorizado por lo que los datos digan.

### Fase 7 — Lanzamiento a PROD (fuera del alcance actual; solo el checklist)
Proyecto Supabase separado ya hecho (gate) → migración de datos PROD al nuevo proyecto **o** aplicar migraciones al actual (decidir en su momento) · Stripe live + webhook live · dominio nuevo como PROD, 301 desde `whisper.beshy.es` · quitar noindex · OAuth/reCAPTCHA/VAPID live · backup completo antes · `git pull` + build + `pm2 reload` en PROD · smoke tests · comunicar a usuarios antiguos (email/push) con la oferta de fundadores.

---

## 5. Suscripción: tiers y precios

### 5.1 Tiers sobre features que ya existen (hipótesis)

| | Base 0 € | Plus | Pro |
|---|---|---|---|
| Whispers día/noche, feed, likes, reposts, follows, DMs, búsqueda | ✔ | ✔ | ✔ |
| Racha silenciosa + día de gracia | ✔ | ✔ | ✔ |
| Objetivos diarios, prompts, cita diaria | ✔ | ✔ | ✔ |
| Hábitos | 3 activos | ilimitados + niveles + partner | ilimitados + niveles + partner |
| Estadísticas, calendario de actividad, gráficas y evolución de hábitos | básico (últimos 30 días) | completo | completo |
| On This Day / ritual de relectura | último año | completo | completo |
| Manifestaciones | 1 activa | ilimitadas | ilimitadas |
| Timer de foco | — | ✔ | ✔ |
| Export imagen | con marca | sin marca + PDF | sin marca + PDF |
| Iniciativas | unirse a 1 a la vez | unirse ilimitado | **crear** iniciativas y retos para tu círculo (hoy solo admin) |
| Resumen semanal "lo que has construido" | — | ✔ | ✔ + informe mensual narrativo |
| Franja de notificación personalizable | ✔ | ✔ | ✔ |
| Fundador (25 primeros) | = Pro de por vida | | |

Principio (del estudio de mercado): **el core de journaling y lo social siempre gratis**; se cobra profundidad, analítica, creación de comunidad y exportación. Pagar por escribir contradiría "sin dopamina, con ciencia".

### 5.2 Parrilla de precios (EUR, IVA incluido) — hipótesis a validar

| Tier | Mensual | 6 meses | Anual |
|---|---|---|---|
| Plus | 5,99 € | 29,99 € (5,00 €/mes) | 39,99 € (3,33 €/mes, −44 %) |
| Pro | 9,99 € | 49,99 € (8,33 €/mes) | 69,99 € (5,83 €/mes, −42 %) |

Anclaje: mediana Health & Fitness 39,99 $/año (Plus) y Finch/Reflectly/Day One Gold 60–75 $/año (Pro); mensual en la mediana de categoría (~9,7 $) para que "cuanto más corto, más caro" se lea solo. España es más sensible al precio que EE. UU.: nunca por encima de medianas. Opcional tras agotar los 25 gratis: "Fundador" de pago ~79 € de por vida, cupo 50–100, time-boxed.

### 5.3 Trial
**14 días de Pro, sin tarjeta.** Razones: la conversión se estabiliza a partir de 5 días y un producto de hábitos necesita ≥ 2 ciclos semanales; sin tarjeta no hay cobro automático → cero fricción con la Ley 10/2025 (aviso ≥ 15 días antes de un cobro de renovación, imposible de cumplir con trial de 14 días con tarjeta) y coherente con la marca. Coste: conversión más baja que con tarjeta (25–35 % vs 50 %+). Es una **hipótesis medible**: si la conversión es mala, experimento B con tarjeta y aviso en el momento del alta.

### 5.4 Fundadores
Cupo en `app_config.founders_cap` (25), ampliable desde admin. Se gana al **activar** (primer whisper tras relanzamiento), no al registrarse, para filtrar cazadores de ofertas. "De por vida" se define en T&C como "mientras el servicio exista, plan Pro o su equivalente".

---

## 6. Pagos: comparativa y recomendación

| | Stripe estándar + Billing + Tax | **Stripe Managed Payments** (MoR) | BBVA TPV virtual (Redsys) | Paddle | Polar |
|---|---|---|---|---|---|
| Coste tarjeta EEE | ≈ 2,7 % + 0,25 € | ≈ 6,4 % (8–10 % intl) | ~10 €/mes + ~1,1 % (pedir oferta escrita) | 5 % + 0,50 $ | 3,8–5 % + 0,40–0,50 $ |
| IVA UE / OSS | **Carlos** (035/369) | Stripe es sujeto pasivo | Carlos | Paddle | Polar |
| Suscripciones, trials, portal, dunning | nativo | nativo | **construir todo** | nativo | nativo |
| Facturas / Verifactu | software Verifactu por cada cobro | Stripe factura al cliente; Carlos 1 factura/mes a Stripe (B2B intra-UE) | todo Carlos | igual MoR | igual MoR |
| Test mode STG | sí | sí | básico | sandbox | sandbox |

**Recomendación:** **Stripe con Managed Payments para el MVP.** Con facturación baja, 4 puntos de comisión extra cuestan menos que un error de IVA/OSS o de Verifactu. Elimina OSS, facturas por cobro, reembolsos y disputas de la carga del autónomo. Cuando la facturación supere ~1,5–2 k€/mes, se desactiva MP y se pasa a Stripe estándar + Tax + OSS + software Verifactu: **misma integración** (Checkout + Billing + webhooks), solo configuración. BBVA TPV: descartado para suscripciones (Redsys solo tokeniza; el ciclo de vida lo tendríamos que construir y mantener nosotros). Lemon Squeezy: absorbida por Stripe, descartada.

**Afiliados con MP:** Stripe Connect no es compatible → pago manual mensual contra factura (§ Fase 5). Correcto para el volumen del MVP.

---

## 7. Checklist legal (España, 2026) — **[G] = confirmar con gestor**

1. **[G]** Alta IAE (763 profesional es lo habitual; algunos usan 845/769.9) — modelos 036/037.
2. **[G]** IVA: 21 % ES; B2C UE = IVA del país del cliente, OSS (035 + 369 trimestral) obligatorio al superar 10 k€/año; fuera UE sin IVA. **Con Managed Payments nada de esto recae sobre Carlos** → confirmar cómo contabilizar la factura mensual a Stripe (349).
3. **Verifactu**: obligatorio para autónomos el **1-jul-2027** (RDL 15/2025). Recibos de Stripe ≠ factura española. Con MP: 1 factura/mes; sin MP: software Verifactu (Holded, Quipu, BeeL…).
4. **Precios siempre con IVA incluido** al consumidor (RDL 24/2021). Botón "Suscribirse con obligación de pago".
5. **Desistimiento 14 días**: suscripción digital = servicio → el consumidor lo conserva (C-234/25). En checkout: casilla de solicitud expresa de inicio inmediato + reconocimiento. Política MVP: reembolso íntegro 14 días sin discutir (MP lo gestiona).
6. **Renovación automática** (Ley 10/2025 SAC, art. 97.1.p TRLGDCU): aviso **≥ 15 días** antes de cada cobro con fecha e importe; baja tan fácil como el alta (portal + botón en perfil). Automatizar el aviso desde webhook `invoice.upcoming` (Stripe lo emite ~7 días antes → configurar a 15+ o email propio programado).
7. **LSSI-CE**: aviso legal con nombre, NIF, domicilio, email. **T&C** con tiers, trial, renovación, cancelación, fundadores, cambios de precio.
8. **RGPD/LOPDGDD**: política de privacidad, registro de actividades de tratamiento, cookies con consentimiento previo (AEPD) para GA/Clarity/PostHog, DPA con Supabase y Stripe, región de datos (**verificar**), datos de tarjeta nunca en nuestro servidor (Checkout).
9. **[G] Afiliados**: influencer recurrente = actividad económica → autónomo, factura con IVA y retención IRPF 15 % (7 % nuevos), modelos 111/190 por parte de Carlos. Usuarios: recompensa en especie (meses gratis) → sin flujo de dinero. Contrato de afiliación simple (comisión, base neta, clawback, exclusividad no).
10. Menores: T&C con edad mínima (16 en ES para consentimiento RGPD) y aviso en registro.

---

## 8. Base científica (resumen; fuentes en el informe de investigación)

| Mecanismo | Evidencia | Qué hacemos |
|---|---|---|
| Formación de hábito por señales de contexto | Lally 2010 (mediana 66 días, rango 18–254; fallar un día no rompe); Wood & Neal | Ancla "después de…", mostrar "lo normal son ~66 días", sin meta falsa a 21 |
| Implementation intentions | Gollwitzer & Sheeran 2006, d = 0,65 | Campo "Si… entonces…" obligatorio |
| Self-Determination Theory | Deci & Ryan; METUX (Peters, Calvo, Ryan 2018) | Autonomía (pausar sin castigo), competencia (resumen en sus palabras), relación (partner); ítems METUX en encuestas |
| Recompensa inesperada | Schultz; Skinner | Sorpresa **escasa y de contenido** (On This Day), nunca aleatoria ni en likes |
| Rachas y aversión a la pérdida | Silverman & Barasch 2023; efecto "what-the-hell" | Racha silenciosa, día de gracia, ruptura reparable con atribución externa |
| Fresh start | Dai, Milkman & Riis 2014 | Sugerencias en hitos temporales |
| Compromiso y responsabilidad social | Ariely & Wertenbroch 2002 | Partners e iniciativas (ya existen), "compromiso público" opcional |
| Escritura expresiva / gratitud | Pennebaker; Frattaroli 2006; Emmons & McCullough 2003 | Whispers privados de primera clase; gratitud semanal |
| Progreso, Zeigarnik, peak-end, adaptación hedónica, savoring | Amabile 2011; Masicampo & Baumeister 2011; Kahneman 1993; Sheldon & Lyubomirsky 2012; Bryant & Veroff 2007 | Resumen semanal, tarjeta sin terminar, cierre positivo, rotación de prompts, ritual de relectura |

**Patrones oscuros prohibidos**: recompensas de ratio variable en acciones sociales, scroll infinito, pushes de culpa por racha, revocación de insignias, leaderboards, contadores de likes como señal principal en contenido reflexivo, más de 1 notificación diaria no elegida.

---

## 9. Métricas del MVP (definidas antes de escribir código)

| Pregunta | Métrica | Fuente |
|---|---|---|
| ¿Qué se usa? | DAU por feature; % usuarios con ≥1 hábito, ≥1 iniciativa, ≥1 DM | `product_events` |
| ¿Qué gusta? | METUX d7/d30; NPS d30; respuesta libre en paywall | encuestas en-app |
| ¿Retiene? | D1/D7/D30; rachas ≥ 7/30/66 días; uso del día de gracia | eventos + `streak` |
| ¿Paga? | activación→trial→pago; tier mix; mensual vs anual; churn 30 d; motivo de baja | Stripe + eventos |
| ¿Notificaciones sanas? | entregadas / abiertas / bajas por notificación | eventos + preferencias |
| ¿Afiliados? | clics→activación→pago por código; coste por conversión | `referrals` |

---

## 10. Riesgos

| Riesgo | Mitigación |
|---|---|
| STG comparte DB con PROD y alguien mete contenido de prueba público / manda push | Reglas §3, `PUSH_ENABLED=false`, VAPID nuevo, gate antes de testers |
| Migración aditiva rompe PROD (p. ej. trigger o RLS) | Solo tablas/columnas nuevas; revisión; probar en branch local (`supabase start`) antes de aplicar |
| Trial sin tarjeta convierte poco | Es hipótesis medida; plan B con tarjeta + aviso 15 días |
| Managed Payments no aprobado o comisión cambia | Fallback: Stripe estándar + OSS + Verifactu (misma integración) |
| Gestor tarda | Fase 1 arranca esta semana; el código no cobra en live hasta Fase 7 |
| "Sin dopamina" pero mantenemos rachas/insignias | Rediseño de Fase 3; el copy de landing solo promete lo que la app hace |
| Cazadores de ofertas agotan el cupo de fundadores | Activación real (primer whisper), no registro; cap configurable |
| Deriva de docs otra vez | Fase 0.7 + regla en CLAUDE.md: PR que añade feature actualiza `docs/API.md` |

---

## 12. Progreso (actualizado por la ejecución automática, 2026-09-09)

### Fase 0 — Higiene y STG seguro: **completa y desplegada en STG**
- **Hecho**: WIP cerrado (commit `23dbf63`), `.bak` borrados; `NEXT_PUBLIC_APP_ENV`/`NEXT_PUBLIC_BASE_URL`/`IS_STAGING` centralizados en `src/lib/constants.ts` y sustituidos en los 8 ficheros hardcodeados + `next.config.ts` (host Supabase) + 3 configs de Sentry; `PUSH_ENABLED` como kill-switch en `src/lib/push-notify.ts`; `robots.ts` con noindex real en staging (verificado en vivo); 4 migraciones nuevas en `supabase/migrations/20260909*` (ver abajo); CLAUDE.md y RUNBOOK_STG.md corregidos/creados; DATABASE.md y API.md actualizados con el inventario real.
- **Hallazgo importante**: `habit_badges` **no existe en producción** (verificado por introspección REST, código 42P01) pese a que `GET /api/habits/badges` y `POST /api/cron/check-badges` lo usan — llevan desplegados apuntando a una tabla inexistente. Migración creada (`20260909000004_habit_badges.sql`) pero **no aplicada** (ver bloqueo de acceso abajo).
- **Placeholders / bloqueos**: las migraciones de `notifications`, `reposts`, `challenges`/`challenge_entries` (documentación, no-op) y `habit_badges` (creación real) están **escritas pero NO aplicadas** — este entorno no tiene credenciales de gestión sobre el proyecto Supabase real de BESHY Whisper (no aparece en el MCP de Supabase conectado a esta sesión), solo las claves REST de `.env.local`. Carlos debe aplicarlas a mano desde el SQL Editor de Supabase; instrucciones en `docs/RUNBOOK_STG.md`.
- **Incidente a reportar**: durante la verificación de que las claves VAPID de STG diferían de PROD se ejecutó un `diff` que imprimió el **valor de la VAPID_PRIVATE_KEY de PRODUCCIÓN** en la salida de esta sesión. La clave pública ya es pública por diseño, pero la privada no debería haberse mostrado. Recomendación: rotar el par VAPID de PROD por precaución (regenerar con `npx web-push generate-vapid-keys` y actualizar `.env.local` de PROD + los `push_tokens` seguirán funcionando porque la suscripción del navegador es independiente de la clave del servidor, aunque los clientes ya suscritos dejarán de recibir push hasta que se vuelvan a suscribir — evaluarlo con calma, no es urgente).
- **Necesita a Carlos**: (1) aplicar las 4 migraciones nuevas en el SQL Editor de Supabase; (2) decidir si rotar las VAPID keys de PROD; (3) crear el cliente OAuth de Google específico para `staging.whisper.beshy.es` (paso manual en Google Cloud Console, no automatizable desde aquí) — hasta entonces STG sigue usando el cliente OAuth de PROD para login con Google; (4) nombre del dominio nuevo para completar la Fase 0.4 (DNS + certbot), pendiente desde el principio.

### Fase 4 — Landing, SEO y reposicionamiento: **hecha la parte de código, desplegada en STG**
- **Hecho**: nuevo mensaje de hero ("la red social productiva, sin dopamina", sin scroll infinito ni puntos); `src/lib/pricing.ts` como fuente única de precios/tiers; página `/precios` con toggle mensual/6 meses/anual y banner de fundadores (placeholder); 4 páginas `/legal/*` con banner de "borrador, pendiente de revisión legal" bien visible y contenido estructurado según el checklist §7 del plan; `CookieConsentBanner` que bloquea Google Analytics hasta consentimiento explícito (antes se cargaba sin preguntar); quitado "100% gratuito" de Hero/CTA/FAQ/StructuredData; JSON-LD `offers` ahora lista los 3 planes reales; `sitemap.ts`/`robots.ts` actualizados (`/precios` indexable, `/legal/*` no indexable).
- **Placeholders explícitos**: el contador de fundadores en `/precios` es una constante (`FOUNDERS_CAP=25`, 0 reclamados), no lee ninguna tabla — se conecta a `app_config`/`founders` en cuanto exista (Fase 2). Los botones de "Probar X días gratis" en `/precios` enlazan a `/login` (no hay checkout todavía). Los 4 textos legales son borrador explícito, no listos para publicarse tal cual.
- **No hecho de esta fase**: 4.6 (plan de migración de dominio) no se ha escrito todavía; Search Console y auditoría Lighthouse quedan pendientes (requieren el dominio nuevo/acceso externo).
- **Necesita a Carlos**: revisar y aprobar el copy nuevo de la landing; decidir si el banner de fundadores debe ocultarse hasta tener el contador real o dejarse como está (declarado "próximamente" implícito); revisión legal real de los 4 textos en `/legal/*` antes de quitarles el banner de borrador.

### Fase 2 — Cimientos técnicos: **hecha la base, sin UI de admin todavía**
- **Hecho**: migración `20260909000005_mvp_billing_foundation.sql` (aditiva, no aplicada — mismo bloqueo de acceso que Fase 0) con `plans`, `subscriptions`, `app_config`, `founders`, `product_events`, `stripe_events` y la función `grant_founder_if_available()` (atómica vía `SELECT ... FOR UPDATE` sobre la fila de config, tal como pedía el plan); `src/lib/entitlements.ts` (100% cobertura) con `getEntitlements`, `getMaxActiveHabits`, `activateUserIfNeeded`; `src/lib/stripe.ts` centraliza el cliente Stripe (patrón igual a `push-notify.ts` con VAPID); `src/app/api/billing/checkout`, `.../portal` y `src/app/api/webhooks/stripe` (idempotente por `event.id`, firma verificada con `constructEvent`, ~95% cobertura); JWT/sesión ahora llevan `plan` e `isFounder` (`src/types/next-auth.d.ts`, callbacks en `auth.ts`, con soporte para forzar refresco vía `session.update({ refreshEntitlements: true })`); activación real enganchada en `POST /api/posts/create` (primer whisper); gating real de ejemplo: hábitos activos limitados a 3 en plan Base (`src/app/api/habits/route.ts`, antes solo tenía el techo técnico de 20).
- **No hecho de esta fase**: la pestaña "Config"/"Suscripciones" en `/admin` no se ha construido — es UI, no bloquea el resto del sistema, y el admin ya puede consultar `plans`/`subscriptions`/`app_config` directamente en Supabase Studio mientras tanto. Solo se aplicó UN gating de ejemplo (hábitos); el resto de la tabla de tiers (§5.1 del plan) queda por conectar a `requireFeature`/`getMaxActiveHabits`-equivalentes según se vaya necesitando.
- **Placeholders explícitos**: sin cuenta Stripe real, `checkout`/`portal`/`webhook` responden 503 en cualquier entorno hasta que existan `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET`; los `plans.stripe_price_id_*` quedan `NULL` hasta que Carlos cree los productos/precios en el dashboard de Stripe.
- **Necesita a Carlos**: (1) aplicar la migración `20260909000005` (además de las de Fase 0); (2) cuenta Stripe en modo test → crear productos/precios para Plus y Pro (3 intervalos cada uno) y rellenar `plans.stripe_price_id_monthly/semiannual/annual`; (3) configurar el endpoint de webhook en el dashboard de Stripe apuntando a `https://staging.whisper.beshy.es/api/webhooks/stripe` (o el dominio nuevo) y copiar `STRIPE_WEBHOOK_SECRET` al `.env.local` de STG.

### Fase 6 — Instrumentación: **helper mínimo, sin dashboard**
- **Hecho**: `src/lib/product-events.ts` (`track()`, 100% cobertura) escribe en `product_events` (creada en la migración de Fase 2, tampoco aplicada todavía). Enganchado en `activateUserIfNeeded` (`src/lib/entitlements.ts`): emite `founder_granted` y `trial_started` con los datos reales (posición del fundador, fecha fin de trial).
- **No hecho de esta fase** (dejado fuera deliberadamente por presupuesto de esta sesión, no por dificultad): el resto de eventos listados en el plan (`whisper_created`, `checkout_started`, `subscribed`, `paywall_viewed`, etc.) no están enganchados todavía — cablearlos en `posts/create`, `billing/checkout` y el webhook de Stripe habría tocado suites de tests ya grandes y superaba el margen razonable de esta ejecución. El patrón a seguir para añadirlos es el mismo que en `entitlements.ts`: importar `track` y, en los tests de esa ruta, mockear el módulo `@/lib/product-events` en vez de intentar hacer pasar la llamada por el mock genérico de `supabaseAdmin.from`. Sin esto, no hay encuesta en-app ni dashboard "Validación" en `/admin` — ambos siguen pendientes.
- **Necesita a Carlos**: nada bloqueante; es trabajo de desarrollo puro para la próxima sesión.

### Actualización 2026-09-09 (noche) — STG ya tiene DB propia y aislada

- **Hecho**: proyecto Supabase nuevo (`beshy-whisper-staging`, ref `ptrngcpsdyxdgcmkkruu`, misma organización `beshyesp@gmail.com's Org` en plan Free, región Frankfurt) creado y ya en uso. Esquema completo de PROD clonado mediante `pg_dump --schema-only` (33 tablas, 0 filas, 108 funciones/triggers/políticas RLS) — se necesitó un contenedor `postgres:17-alpine` porque el `pg_dump` del propio servidor es v15 y no puede volcar un servidor v17; conexión por el *session pooler* de Supabase (`aws-0-eu-central-1.pooler.supabase.com:5432`), no por el host directo, que es IPv6-only y este servidor no tiene salida IPv6. Las 5 migraciones de MVP se aplicaron encima; total 40 tablas verificadas. `.env.local` de STG actualizado a las claves del proyecto nuevo (formato nuevo `sb_publishable_`/`sb_secret_`); rebuild + restart verificados (`/`, `/precios`, `/login`, `/api/health` → 200).
- **Bug real encontrado y corregido**: `grant_founder_if_available()` tenía `RETURNS TABLE(granted BOOLEAN, position INTEGER)` — `position` sin comillas es un error de sintaxis en Postgres 17 (colisiona con la gramática de `POSITION()`). Corregido a `"position"` y verificado ejecutando la función de verdad contra la nueva DB. Mismo fix aplicado y commiteado en la rama origen `feature/mvp-fase-2` del checkout de PROD (commit `d57089c`) para que no se repita si se aplica esa migración contra producción más adelante.
- **Incidente propio (detectado y corregido en la sesión)**: al editar `.env.local` de STG con las herramientas de edición (que corren como `root`), el fichero quedó con propietario `root:root` y modo `600`, ilegible para el usuario `beshy` que ejecuta el proceso PM2 real → el build/arranque falló repetidamente (`EACCES`, "no production build") durante unos minutos hasta que se detectó y se corrigió el `chown`/`chmod`. **Lección para la próxima sesión**: tras editar cualquier fichero de estos checkouts como root, comprobar/forzar `chown beshy:beshy` antes de compilar o reiniciar.
- **STG está ahora vacío de usuarios reales** — cualquier login (Google o credenciales) crea una cuenta nueva en la base nueva; las cuentas antiguas de prueba de Carlos/Ángel en la DB compartida no existen aquí.
- **Aún pendiente**: aplicar estas mismas 5 migraciones (con el fix ya incluido) contra la base de datos REAL de producción — sigue sin tenerlas, y `habit_badges` sigue sin existir en PROD (bug ya documentado, sin aplicar). Cliente OAuth de Google propio para STG (sigue usando el de PROD). Cuenta Stripe test + `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET`.
- **Aparte, sin relación con el plan de monetización**: el `pg_dump` reveló una funcionalidad "book club" (6 tablas: `book_club_genres`, `book_club_genre_votes`, `book_club_members`, `book_club_messages`, `book_club_reviews`, `book_club_rounds`, `book_club_suggestions`) que existe en producción y tampoco está documentada en CLAUDE.md ni en `docs/API.md` — revisar en algún momento.

### Incidente de proceso (auto-detectado y corregido en la propia sesión)
Durante esta ejecución se usó `/home/beshy/beshy-whisper` (el checkout de **PROD**) también como
workspace de desarrollo: cada fase se validó corriendo `pnpm run build` ahí mismo mientras el
repo estaba en una rama `feature/mvp-fase-N`. Eso sobrescribió el `.next` en disco con builds de
código de monetización sin terminar. El proceso PM2 `beshy-whisper` en memoria **no se reinició
en ningún momento** (mismo PID y uptime de 9 días verificado al principio y al final), así que
PROD sirvió en todo momento el build correcto — pero si algo externo lo hubiera reiniciado
(caída, OOM, reboot del servidor) durante la ventana en que el `.next` en disco no coincidía con
`main`, habría servido código a medio construir. Se detectó y corrigió dentro de esta misma
sesión: `git checkout main`, `pnpm install --frozen-lockfile`, `pnpm run build` de nuevo — el
checkout quedó en `main` @ `23dbf63` (el commit de limpieza de Fase 0.1, el único cambio real que
tiene respecto a lo que corría en memoria) con `.next` reconstruido en consecuencia, y se
verificó de nuevo que el proceso seguía siendo el mismo (PID/uptime sin cambios).
**Regla para la próxima sesión**: nunca ejecutar `pnpm run build`/`pnpm install` en
`/home/beshy/beshy-whisper` estando en una rama distinta de `main`; usar un `git worktree`
separado (o el propio checkout de STG) para compilar y verificar ramas de feature.

## 13. Progreso — sesión 2026-09-23 (Fase 2 remanente, Fase 6, arranque de Fase 3)

Todo commiteado y desplegado en STG, sobre la base de datos ya aislada (§ actualización
2026-09-09 noche). 1284 tests, lint y build verdes antes de cada despliegue.

### Fase 2 — completada
- **Hecho**: pestañas `/admin` → Config (edita `founders_cap`/`founders_enabled`/`trial_days`
  en caliente) y Suscripciones (listado + mezcla de tiers), backed by
  `/api/admin/config` y `/api/admin/subscriptions`. `entitlements.ts` gana
  `getMaxActiveManifestations` y `requireMinPlan(userId, minPlan)` genérico (rank
  free<plus<pro). Gating real conectado en `POST /api/manifestations` (1 activa en
  Base, antes sin límite por plan) y `POST /api/generate-pdf` (Plus+ únicamente).
- **No hecho de esta fase**: timer de foco, "crear iniciativas" (Pro) y el resumen
  semanal no tienen gating todavía — timer e iniciativas porque tocan semántica de
  admin-only existente (mezclar rol admin con plan de pago es una decisión de
  producto que no tomé por mi cuenta); resumen semanal directamente no existe como
  feature en el código todavía.
- Commit: `33bc366`.

### Fase 6 — completada
- **Hecho**: `track()` enganchado en los puntos naturales: `whisper_created`
  (posts/create), `habit_created` (habits POST), `checkout_started`
  (billing/checkout), `subscribed` (webhook `checkout.session.completed`), y
  `paywall_viewed` en los tres 403 de arriba. Dashboard "Validación" en `/admin`
  (`GET /api/admin/validation`): usuarios únicos por evento en 7 días, funnel
  activación→prueba→pago derivado de los propios eventos (no hay evento
  `activated` explícito — se calcula como unión de `founder_granted` ∪
  `trial_started`, ver el código para el porqué), mezcla de tiers.
- **No hecho de esta fase**: `trial_expired` no se dispara en ningún sitio — no
  hay cron que detecte la transición, solo se calcula "al vuelo" dentro de
  `getEntitlements` en cada request, que no es un buen sitio para trackear un
  evento (se ejecutaría en bucle). Necesita un cron dedicado cuando exista Stripe
  de verdad. `notification_slot_changed` tampoco — depende del selector de franja
  de Fase 3, que no llegué a hacer (ver abajo).
- Commit: `ec042dd`.

### Fase 3 — arrancada, 1 de 5 ítems
- **Hecho**: implementation intention obligatoria al crear un hábito nuevo
  ("¿después de qué? / ¿qué harás?", Gollwitzer & Sheeran 2006). Migración aditiva
  `20260923000001_habit_implementation_intention.sql` (columnas nullable
  `if_then_cue`/`if_then_action` en `habits`) ya **aplicada contra la DB de STG**
  (no contra PROD — sigue pendiente si algún día se despliega ahí). Zod las acepta
  como opcionales (para no romper otros clientes futuros de la API), pero el
  wizard (`ConfigureStep.tsx` + `validateStep2` en `habit-wizard/index.tsx`) las
  exige antes de dejar avanzar al paso de confirmación. Solo cubre la creación,
  no la edición (`updateHabitSchema` no las acepta todavía).
- **No hecho de esta fase** (por presupuesto de esta sesión, no por dificultad,
  en el orden que decía el plan): racha silenciosa con día de gracia + copy de
  ruptura reparable (toca `src/lib/streak.ts` y el cron de recordatorios —
  bastante más grande que lo demás); tarjeta "reflexión de noche sin terminar"
  fija en el feed; cierre peak-end tras publicar (una línea de un whisper
  pasado); selector de 1 franja diaria de notificación (sustituye a los 3
  recordatorios fijos de `constants.ts` — necesitaba tocar
  `notification-preferences.ts`, la UI de preferencias y probablemente el cron,
  demasiado para el margen que quedaba).
- Commit: `7cd53d6`.

### Fase 5 (afiliados) — no empezada
Sin tocar. Sigue siendo la de menor prioridad de las cinco y no llegué con
margen razonable.

### Necesita a Carlos (nuevo, además de lo ya listado más abajo)
- Aplicar `20260923000001_habit_implementation_intention.sql` contra PROD si
  algún día se sincroniza ese trabajo allí (no es urgente: PROD no usa nada de
  esto).
- Decidir si "crear iniciativas/retos" pasa a ser Pro-only además de admin-only,
  o si esa capacidad Pro se implementa aparte sin tocar el rol admin existente.

## 11. Próximos pasos inmediatos

1. Carlos: nombre del dominio nuevo + confirmar Stripe MP + aprobar parrilla §5.2 y trial §5.3.
2. Carlos/Ángel: cita con gestor con la lista [G] de §7.
3. Claude: Fase 0 completa en rama `feature/stg-hardening` (PR a `main`, deploy solo a STG).
4. Claude: Fase 2 en `feature/billing-foundation` en cuanto exista la cuenta Stripe en test.
5. Claude: siguiente sesión — terminar Fase 3 (racha silenciosa, tarjeta de reflexión, cierre
   peak-end, selector de franja de notificación) y empezar Fase 5 (afiliados).

## 14. Progreso — sesión 2026-09-23 (tarde): Fase 3 completa y Fase 5 (afiliados)

Todo en STG (`main` del checkout de STG, DB aislada `ptrngcpsdyxdgcmkkruu`). 1488 tests, lint,
`tsc` (código de app) y build verdes antes de cada despliegue. PROD no se ha tocado.

### Fase 3 — completada (los 4 ítems que faltaban)
- **Racha silenciosa con día de gracia** (`src/utils/streak-helpers.ts`, pura, 100 %): un día
  cuenta si hay al menos un whisper; hoy nunca rompe la racha (está en curso); cada semana
  lunes-domingo absorbe un día sin escribir. Estados `active` / `grace_used` / `broken` / `none`.
  Unifica la racha visible del perfil (`useActivityData`, que antes contaba en UTC y nunca se
  rompía) y la del cron (`getUserStreakResult`, que antes exigía DÍA+NOCHE y además empezaba
  por hoy, así que el aviso de racha nunca llegaba a dispararse — era código muerto).
  Mensaje de reparación/atribución externa solo en tu propio perfil (`showStreakGuidance`).
- **Una sola franja de recordatorio** (mañana 10:00 / tarde 15:00 / noche 21:30, por defecto
  noche): columna `users.reminder_slot` (migración `20260923000002`, aplicada en STG),
  `GET/PUT /api/user/reminder-slot`, selector en Preferencias de notificación, evento
  `notification_slot_changed`. El cron manda **como mucho un recordatorio al día**, solo si
  falta el whisper de esa franja, con copy sin aversión a la pérdida. Tipo nuevo
  `reminder_daily` sustituye a `reminder_morning/streak/night`; la migración respeta a quien ya
  los tenía silenciados. **El push "¡Cuidado con tu racha!" desaparece.**
- **Tarjeta "reflexión de noche sin terminar"** arriba del feed desde las 18:00 hasta que se
  escribe el whisper de noche (`NightReflectionCard`).
- **Cierre peak-end**: tras publicar, una línea de un whisper propio de hace ≥ 7 días
  (`GET /api/posts/memory-line`, `PeakEndMemory`), nunca métricas.
- Insignias sin tocar (decisión de producto pendiente).

### Fase 5 — afiliados y referidos: completada (a falta de Stripe real)
- Migración `20260923000003` (aplicada en STG): `affiliates`, `referral_codes`, `referrals`,
  `referral_rewards`, `affiliate_commissions`, `affiliate_payouts`.
- **Captura**: `?ref=CODE` en cualquier página → `ReferralCapture` → `POST /api/referrals/capture`
  valida el código y pone cookie `bsy_ref` firmada HMAC-SHA256 (`NEXTAUTH_SECRET`), httpOnly,
  30 días; registra `referral_click`. Verificado en vivo en STG.
- **Atribución en la activación** (primer whisper, solo si esa petición activó al usuario):
  anti-autorreferido (usuario y afiliado vinculado), una atribución por usuario, códigos
  inactivos/afiliados pausados rechazados.
- **Usuarios**: 1 mes de Plus por amigo activado, máx. 6 por año móvil, apilables
  (`referral_rewards`; `getEntitlements` sube Base→Plus mientras dure, nunca baja un plan de pago).
- **Afiliados**: checkout añade `ref_code` a la metadata y aplica el promotion code del
  afiliado si existe. Webhook: `checkout.session.completed` marca conversión; `invoice.paid`
  registra comisión (% del afiliado, 10 % por defecto) sobre `total_excluding_tax`, solo los 12
  primeros meses, idempotente por factura; `charge.refunded` hace clawback proporcional.
- **Admin → Afiliados**: alta (solo autónomos/empresas con factura, casilla obligatoria),
  listado por mes y **CSV mensual** (`/api/admin/affiliates/report?period=YYYY-MM`,
  protegido contra inyección de fórmulas).
- **`/invitar`** (enlace desde el perfil): enlace personal, meses regalados, y panel de
  afiliado (clics, activaciones, suscripciones, comisión por mes) si el usuario es afiliado.
- **Bug previo corregido de paso**: el checkout no pasaba `subscription_data.metadata`, así que
  los eventos `customer.subscription.*` llegaban sin `user_id` y se descartaban.

### No hecho / placeholders
- Antiabuso por IP/dispositivo: no implementado (solo por usuario).
- La comisión se calcula sobre el importe sin IVA; **no se descuentan las fees de Stripe**
  (el plan decía "neto de fees") — confirmar base con el gestor.
- `/api/user/streak` y el hook `useReminderNotifications` (sin uso en la UI) siguen con la
  definición antigua de racha; el evento `trial_expired` sigue sin disparar.
- Gating de timer / crear iniciativas / resumen semanal: sigue pendiente (decisión de producto).

### Necesita a Carlos
1. Stripe (test): productos/precios → `plans.stripe_price_id_*`; `STRIPE_SECRET_KEY` y
   `STRIPE_WEBHOOK_SECRET` en `.env.local` de STG; activar en el endpoint del webhook los
   eventos `checkout.session.completed`, `customer.subscription.created/updated/deleted`,
   `invoice.paid`, `invoice.payment_failed`, `charge.refunded`. Opcional: un promotion code
   por afiliado (se guarda en `referral_codes.stripe_promotion_code_id`).
2. Gestor: base de la comisión (con o sin fees), retención IRPF y modelos 111/190 para afiliados.
3. Para PROD (Fase 7): aplicar también `20260923000001-3`.

## 15. Stripe en modo test configurado y ciclo de pago verificado (2026-10-09)

- **Hecho**: cuenta Stripe (entorno de prueba, ES, EUR). Productos Plus/Pro con 3 precios cada uno (IVA incluido, lookup keys `plus_monthly`…`pro_annual`, `metadata.plan_code` en producto y precio), IDs guardados en `plans` de STG. Webhook `we_…` → `https://staging.whisper.beshy.es/api/webhooks/stripe` con los 7 eventos que maneja la ruta. Portal de cliente: cambio de plan con prorrateo, baja al final del periodo con motivo, método de pago, facturas, enlaces legales. Métodos de pago activos: tarjeta, Apple Pay, Google Pay, Link, PayPal, SEPA, Bizum, Revolut Pay, Amazon Pay, Klarna y otros que Stripe ofrece por defecto. `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET` en `.env.local` de STG.
- **Bug corregido** (`72dce7a`): el webhook decidía el plan con `subscription.metadata.plan_code`, que el portal nunca actualiza (un cambio Plus→Pro se quedaba en Plus) y, si faltaba, concedía Pro. Ahora `src/lib/billing-plans.ts` lo deduce del precio (metadata del precio → tabla `plans` → metadata de la suscripción) y, si no puede, no concede plan de pago.
- **Verificado de extremo a extremo con un usuario de prueba** (`stripe-test@beshy.es`, solo en STG): login real → `/api/billing/checkout` devuelve URL de Stripe Checkout → suscripción Plus activa en DB → cambio a Pro reflejado (con la metadata aún en "plus") → baja al final del periodo → reembolso (`charge.refunded`) → cancelación → la sesión vuelve a `free`. 6 eventos procesados, 0 errores.
- **Pendiente**: el pago en la página alojada de Stripe se probó vía API, no desde un navegador. Stripe Tax no está activado en el checkout (`automatic_tax`); decidir con el gestor junto con Managed Payments. **Rotar la clave `sk_test_` antes de producción** (se pasó por chat).
