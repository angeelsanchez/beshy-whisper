# Estudio: BESHY Whisper en App Store y Google Play

Fecha: 2026-10-19 · Alcance: costes, rutas PWA→tiendas, cobros, capacidades nativas (widgets, Watch, bloqueo de apps, Live Activities) y plan por fases para un solo desarrollador.
Datos verificados en fuentes de 2025–2026 (al final). Donde las fuentes no coinciden, se indica.

**Punto de partida del repo:** Next.js 15 con `output: 'standalone'` (necesita servidor Node: no es una exportación estática), 19 páginas (13 cliente y 6 de servidor: landing, legal y `/precios`), NextAuth JWT de 30 días en cookie, Google + Credentials, web push VAPID con `public/sw.js`, manifest PWA correcto (`id`, iconos maskable 192/512, `display: standalone`), checkout de Stripe en web y `DELETE /api/user/account` ya hecho. **No hay denunciar contenido ni bloquear usuarios**: lo exigen las dos tiendas (§6).

---

## 1. Costes, papeleo y plazos

| Concepto | Apple | Google Play |
|---|---|---|
| Cuota | 99 USD/año (se cobra en moneda local). Sin descuento para particulares ni estudiantes | 25 USD, un solo pago |
| Exención | Solo para entidades jurídicas sin ánimo de lucro, centros educativos acreditados o administraciones, y solo si no venden bienes digitales. **Un autónomo no puede pedirla** | No existe |
| Tipo de cuenta para un autónomo | **Individual**. Apple: "si eres empresario individual, date de alta como individuo". El vendedor que se muestra es tu nombre legal. Sin D-U-N-S | Personal (con verificación de identidad) |
| D-U-N-S | Solo para organizaciones (SL, SA…). Gratis, hasta 5 días hábiles de D&B y 2 más hasta que le llega a Apple | Lo piden las cuentas de organización |
| Verificación | Apple ID con 2FA y documento de identidad. El alta individual suele estar lista el mismo día o en 48 h | Nombre legal, dirección, email, teléfono y documento. Obligatoria en Play desde 2023; desde 2026 también para distribuir fuera de Play (empieza a aplicarse el 30-09-2026 en BR, ID, SG y TH, y en todo el mundo en 2027) |
| Requisito de pruebas | No hay (TestFlight es opcional) | **Cuentas personales creadas después del 13-11-2023: prueba cerrada con ≥ 12 testers apuntados sin interrupción durante 14 días** antes de pedir acceso a producción (antes eran 20). Las cuentas de organización están exentas. La prueba interna no cuenta |
| DSA (UE): estado de "comerciante" | Obligatorio declararlo. Quien cobra (IAP o suscripción) es comerciante: **la dirección (sirve un apartado de correos), el teléfono y el email aparecen en la ficha pública**. Desde el 17-02-2025 las apps sin el dato verificado se retiraron de la UE | Lo mismo en Play Console |
| Primera revisión | De 24 a 48 h en la mayoría de los casos. Más ciclos si te rechazan por la 4.2 | Revisión de días. Antes, los 14 días de prueba cerrada |

**Consecuencia práctica:** el cuello de botella en Android son los 14 días con 12 testers. Hay que empezar a reclutarlos ya (entre 15 y 20, por si alguno se cae), desde la beta cerrada de pago de `PLAN_SALIDA.md`. Para no publicar tu domicilio por la DSA, usa un apartado de correos o un domicilio profesional y un número de teléfono que no sea el personal. Ese domicilio debe coincidir con el aviso legal (P0-8a).

---

## 2. Rutas de la PWA a las tiendas

| Ruta | Esfuerzo (1 dev) | Riesgo de rechazo | Push | Widgets / Watch / Screen Time / Live Activity |
|---|---|---|---|---|
| **(a) TWA con Bubblewrap o PWABuilder (Android)** | 1–3 días + 14 de prueba | Bajo. Play acepta las TWA si cumplen su política (pagos, UGC, borrado de cuenta) | **Web push sin cambios** gracias a la delegación de notificaciones de Chrome (`enableNotifications: true`). En Android 13+ hay que pedir `POST_NOTIFICATIONS` (android-browser-helper ≥ 2.6.2 trae la activity para pedirlo) | Ninguno. Es Chrome a pantalla completa |
| **(b) Wrapper iOS de PWABuilder** | 2–4 días | **Alto** (4.2 "repackaged website"). El repo de iOS se archivó el 11-09-2025: ahora lo mantiene la comunidad, sin el equipo de PWABuilder. Hay incidencias abiertas con OAuth en WKWebView | **No**: web push no funciona dentro de WKWebView | No |
| **(c) Capacitor** | Con `server.url` remoto: 1–2 semanas. Empaquetando el front: 3–6 semanas, porque obliga a pasar a `output: 'export'`, a sacar las 6 páginas de servidor y a dejar de usar la cookie de NextAuth | Con URL remota, **alto**: el propio equipo de Capacitor dice que `server.url` no está pensado para producción, y hay rechazos 4.2 de 2026 incluso con plugins en Swift. Empaquetado y con funciones nativas, medio | Plugin nativo (APNs/FCM), no web push | Sí, pero cada extensión (widget, Live Activity, Screen Time, Watch) es un target nativo en Swift aparte. Capacitor solo hace de puente |
| **(d) Expo / React Native compartiendo la API** | 6–10 semanas para un MVP de iOS + Android con las rutas principales | Bajo: es una app nativa de verdad | Expo Notifications o APNs/FCM directo | **El mejor encaje**: `expo-widgets` (estable desde SDK 56) hace widgets interactivos y Live Activities en React. Watch y Screen Time con `@bacons/apple-targets` y módulos Expo en Swift |

**Lectura:** en Android la TWA es casi gratis y sirve tal cual (incluido el push). En iOS no hay ruta barata segura. Un wrapper fino se juega la 4.2 en cada actualización, no solo en la primera. Además, todo lo que pide el fundador (widgets, Watch, bloqueo de apps, Live Activity) es código Swift sea cual sea el wrapper. Si de todos modos vas a escribir Swift y a montar autenticación con token, Expo da una app nativa que pasa la revisión, y Capacitor solo ahorra el primer mes.

---

## 3. Compras dentro de la app: qué pasa con Stripe

### 3.1 Apple (la tienda española es UE)

| Situación | Regla | Comisión |
|---|---|---|
| Vender Plus/Pro dentro de la app | 3.1.1: IAP obligatorio para contenido digital | 15 % con el **Small Business Program** (< 1 M USD de ingresos netos al año; hay que darse de alta) y también para renovaciones a partir del primer año. Desde el 01-10-2026 el estándar en la UE es 26 % |
| Enlace a la web para pagar, **UE** | Nuevos términos únicos de la UE (anunciados el 18-08-2026, en vigor desde el 01-10-2026). Desaparecen la Core Technology Fee, la Initial Acquisition Fee y la Store Services Fee, y el addendum del External Purchase Link Entitlement queda sustituido. Ya se puede ofrecer IAP **y** pago alternativo a la vez | **15 %, o 10 % para pequeños desarrolladores**, sobre compras hechas en los 7 días siguientes a tocar el enlace. Pago alternativo dentro de la app: 20 % (10 % reducido). Distribución fuera del App Store: Core Technology Commission del 5 % |
| Enlace a la web, **EE. UU.** | Desde el 01-05-2025 (desacato en Epic v. Apple) está permitido sin entitlement ni pantallas de aviso | 0 % por ahora. El 9.º Circuito (dic. 2025) permite una comisión "basada en costes", el tribunal de distrito fija la tasa y el Supremo admitió el recurso de Apple el 30-06-2026. **Puede cambiar en 2027** |
| Resto de países | Prohibido enlazar o invitar a pagar fuera | — |
| App sin compra y que reconoce la suscripción web | 3.1.3(b) "Multiplatform": puedes dar acceso a lo comprado en la web **siempre que esos mismos productos también estén disponibles como IAP**. La excepción "reader" (3.1.3(a)) solo cubre revistas, libros, música y vídeo: **BESHY no entra**. La 3.1.3(f) cubre solo VoIP, almacenamiento en la nube, email y hosting | — |

**Conclusión para iOS:** "solo web, sin IAP" va contra la letra de la 3.1.3(b) y te pueden rechazar en cualquier actualización. Lo recomendado es **IAP con RevenueCat**: gratis hasta 2.500 USD de ingresos mensuales; después, 1 % (las fuentes no coinciden en si es sobre el total o solo sobre el exceso). Opcionalmente, añadir un enlace a la web en la UE y en EE. UU. Sale así:

- Stripe web: unos 1,5 % + 0,25 € y 0 % de Apple.
- IAP: 15 % (SBP) + 0–1 % de RevenueCat.
- Enlace web desde la app en la UE: 10 % (pequeño desarrollador) + Stripe.

El servidor ya tiene `subscriptions` y entitlements. RevenueCat avisa por webhook a una ruta nueva `/api/webhooks/revenuecat`, que escribe en la misma tabla con `source='app_store'`. Así una sola fuente de verdad sirve para web y app.

### 3.2 Google Play (EEE)

- Desde el **30-06-2026** (EEE, Reino Unido y EE. UU.) rige el modelo nuevo: tasa de servicio del **10 % para suscripciones con renovación automática** por cualquier vía, más un 5 % de tasa de facturación si usas Google Play Billing. Los enlaces a la web para suscripciones también pagan el 10 %. Este modelo sustituye a User Choice Billing y al External Offers Program. Google dice que publicará "en los próximos meses" los detalles del programa de enlaces externos.
- Para la TWA (Fase A) hay dos salidas: (1) no mostrar ninguna compra dentro de la TWA y que la app solo dé acceso a lo ya comprado en la web; (2) integrar Play Billing mediante la Digital Goods API de las TWA. **Decisión: (1) en la Fase A** (detectar la TWA con un `start_url` propio, p. ej. `/?src=twa`, y ocultar `/precios`, `PlanCta` y los enlaces al portal), y RevenueCat con Play Billing cuando llegue la app Expo.

---

## 4. Capacidades nativas

### 4.1 iOS

| Capacidad | API | Qué permite | Requisitos y límites |
|---|---|---|---|
| **Bloquear apps durante el foco** (Opal, one sec, Forest) | FamilyControls (autorización `.individual` y selector de apps con tokens opacos) + ManagedSettings (`shield` de apps, categorías y webs) + DeviceActivity (horarios y umbrales). La pantalla de bloqueo se personaliza con las extensiones ShieldConfiguration y ShieldAction | Bloquear apps o categorías elegidas por el usuario mientras dura un Pomodoro. Opal lo hace así desde iOS 16 (antes usaba una VPN). Su modo "Deep Focus" no se puede saltar | **Entitlement de distribución**: lo solicita el Account Holder en `developer.apple.com/contact/request/family-controls-distribution`, **por cada bundle ID** (app y cada extensión). Un desarrollador individual puede pedirlo si el caso de uso de bienestar digital es real. Tarda de una a más de cuatro semanas, y en 2026 hay solicitudes paradas. En desarrollo funciona sin aprobación, pero no se puede subir a TestFlight. **Pídelo el primer día.** La app nunca ve qué apps eligió el usuario |
| Widgets interactivos | WidgetKit + App Intents (botones y toggles, iOS 17+) | "Escribir whisper", racha, hábitos de hoy con check | La extensión comparte datos con la app mediante un App Group |
| Pomodoro en Live Activity y Dynamic Island | ActivityKit | Cuenta atrás en la pantalla de bloqueo con `Text(timerInterval:)`, que avanza sola sin push. Se actualiza por APNs (`apns-push-type: liveactivity`) para pausar o reanudar desde otro dispositivo | Máximo 8 h activa más 4 h visible; 5 a la vez por app; ~4 KB por push. Desde watchOS 11 aparece sola en el Smart Stack del Watch |
| Apple Watch | App watchOS en SwiftUI + complicaciones con WidgetKit | Timer de foco, check de hábitos y racha en la esfera | Swift nativo. Expo lo permite como target (`watch-widget` o una app de Watch), pero se escribe en Swift |
| Focus Filters | App Intents `SetFocusFilterIntent` (iOS 16+) | Al activar un Foco del sistema, BESHY oculta el feed o los DMs y deja solo "escribir" | Barato (1–2 días) y encaja con "No Dopamine" |

### 4.2 Android

| Capacidad | API | Restricciones de Play |
|---|---|---|
| Saber qué app está en primer plano | `UsageStatsManager` (acceso especial `PACKAGE_USAGE_STATS`, lo concede el usuario en Ajustes) | Declaración de datos y aviso destacado. `QUERY_ALL_PACKAGES` exige formulario y justificación de uso principal |
| Bloquear o interceptar apps (one sec en Android) | `AccessibilityService` + overlay | **No es una herramienta de accesibilidad**, así que no puede usar `isAccessibilityTool`. Hay que hacer la declaración en Play Console con **vídeo**, aviso destacado y consentimiento. En **Android 17, con Advanced Protection activado, el sistema revoca este permiso** a las apps que no son de accesibilidad. Es frágil también por la optimización de batería de cada fabricante |
| Foco "suave" | `NotificationManager.setInterruptionFilter` (permiso de acceso a No molestar) | Riesgo bajo. Buena primera versión |
| Bienestar digital del sistema | Sin API pública | — |
| Widgets | Jetpack Glance | — |
| Wear OS | Tiles API + complicaciones | — |
| Timer en curso | Notificación continua + foreground service. `shortService` no sirve (3 min). Habría que usar `specialUse`, con justificación y vídeo en Play Console (Android 14+), o una alarma exacta para el aviso final | Declarar el tipo de FGS en *App content* |

**Recomendación de producto:** en iOS, bloqueo real con Screen Time (es la API oficial y la que usa Opal). En Android, empezar con No molestar + aviso al volver a la app y dejar AccessibilityService para más adelante, si los datos lo justifican.

---

## 5. Arquitectura y fases

### Fase A: Play con TWA (esta semana + 14 días)

- Bubblewrap o PWABuilder, paquete `es.beshy.whisper` (no se puede cambiar después), `/.well-known/assetlinks.json` con el SHA-256 de **Play App Signing** (si no coincide, aparece la barra de URL), target SDK 36 y `enableNotifications: true`.
- Excepción para `/.well-known/assetlinks.json` en `middleware.ts`/Nginx y `Content-Type: application/json`.
- Modo TWA: sin UI de compra (§3.2).
- **Requisitos previos de Play**: denunciar y bloquear (UGC), enlace web para el borrado de cuenta (ya existe el endpoint), formulario de seguridad de los datos y estado de comerciante DSA.
- Esfuerzo: 2–3 días de configuración + 4–6 días de denunciar/bloquear (sirve también para iOS) + 14 días de prueba cerrada.

### Fase B: app Expo para iOS (y luego Android, que sustituye a la TWA) – 8–12 semanas

| Bloque | Esfuerzo | Nativo obligatorio |
|---|---|---|
| Autenticación móvil con token (ver abajo) + Sign in with Apple | 4–6 días | `expo-apple-authentication` |
| UI de Expo: feed, crear, perfil, hábitos, timer y DMs (reutilizando tipos y esquemas Zod de `src/lib/schemas`) | 5–7 semanas | No |
| Push nativo | 3–5 días | APNs (.p8) / FCM |
| IAP con RevenueCat + webhook → `subscriptions` | 4–5 días | SDK |
| Widgets + Live Activity del Pomodoro (`expo-widgets`) | 1–2 semanas | No con expo-widgets, sí si usas SwiftUI a mano |
| Screen Time (FamilyControls + 3 extensiones) | 2–3 semanas + espera del entitlement | **Sí, Swift** (módulo Expo + `@bacons/apple-targets`) |
| Focus Filter | 1–2 días | App Intent en Swift |

**Autenticación compartida:** la cookie de NextAuth no sirve en una app nativa.
- Ruta nueva `POST /api/mobile/auth`, que recibe uno de estos tres:
  - credenciales, reutilizando el lockout y bcrypt;
  - `id_token` de Google, verificado con las claves de Google;
  - `id_token` de Apple.
- Devuelve un **access token corto** (15 min, JWS firmado con un secreto propio `MOBILE_JWT_SECRET`, no con `NEXTAUTH_SECRET`) y un **refresh token opaco, rotatorio y guardado como hash** (30 días, revocable).
- Un helper `getAuthUser(request)` acepta la sesión de NextAuth o el `Authorization: Bearer`, y pasan a usarlo las rutas que llame la app. El rate limit y la propiedad de los datos no cambian.
- Los tokens van en el Keychain (`expo-secure-store`). Se comparten con widgets y extensiones mediante el grupo de acceso al Keychain y el App Group.
- Añadir el proveedor Apple a NextAuth para la web también, para que la misma cuenta funcione en ambos sitios.

**Push compartido:** columna `platform` (`web` | `apns` | `fcm` | `expo`) en `push_tokens`. Dentro de `src/lib/push-notify.ts` se elige el canal según el tipo, y **`sendPushToUserIfEnabled()` sigue siendo la única puerta de entrada** (las preferencias se respetan igual). En STG, `PUSH_ENABLED=false` también corta APNs y FCM.

### Fase C: Watch y Wear OS (3–5 semanas)

- Antes de hacer una app de Watch, el Pomodoro ya sale en el Watch gratis como Live Activity (watchOS 11).
- Después, app watchOS en SwiftUI (timer + check de hábitos + complicación de racha) en 2–3 semanas.
- Tile de Wear OS en 1–2 semanas.

**Material necesario:** EAS Build compila iOS en la nube (tiene plan gratuito con un cupo de builds), pero las extensiones de Screen Time y del Watch se depuran en la práctica con Xcode en un Mac y en un iPhone real. Presupuesta un Mac (un Mac mini de segunda mano) antes de la Fase B.

---

## 6. Riesgos de revisión en el App Store propios de BESHY

| Regla | Estado en BESHY | Qué hacer |
|---|---|---|
| **1.2 UGC**: filtro de contenido inaceptable, denunciar con respuesta rápida, **bloquear usuarios** y contacto publicado | Whispers, DMs, iniciativas y bio. **No hay denunciar ni bloquear** | Tabla `reports` + `user_blocks`, botón en whisper, perfil y DM, cola en `/admin`, filtro de palabras al publicar, email de soporte en la app. **Es lo que más probablemente provoque un rechazo.** Play lo exige igual |
| **5.1.1(v)**: borrado de cuenta dentro de la app | `DELETE /api/user/account` + UI (P0-8b) | Accesible desde Perfil en la app nativa, no solo como enlace web. Play pide además una URL web de borrado |
| **4.8**: con Google hay que ofrecer un login equivalente que limite los datos a nombre y email, permita ocultar el email y no rastree | Google + email/contraseña | **Sign in with Apple** (lo cumple). Gestionar los emails de relay `privaterelay.appleid.com` y el borrado vía la API de revocación de Apple |
| **4.2**: funcionalidad mínima | Riesgo solo con un wrapper | Expo + widgets + Live Activity + Screen Time |
| **3.1.1 / 3.1.3(b)** | Stripe web | IAP vía RevenueCat. `/precios` y el portal de Stripe se ocultan en iOS, salvo el enlace permitido en la UE y EE. UU. |
| Etiquetas de privacidad | Supabase, Sentry, reCAPTCHA, Stripe | Declarar: email, nombre, ID de usuario, contenido del usuario, fotos (avatar), datos de diagnóstico (Sentry) y compras. Sin tracking. Manifiesto de privacidad (`PrivacyInfo.xcprivacy`) para los SDK |
| Clasificación por edad (nuevo cuestionario; obligatorio desde el 31-01-2026, con tramos 13+/16+/18+) | UGC sin filtrar + DMs + bienestar | Contar con **16+ o 18+**. Responder de forma coherente con la política de menores de los Términos |
| DSA comerciante | Cobra, así que es comerciante | Apartado de correos y teléfono profesional antes de enviar la primera versión |

---

## Qué hacer esta semana

| # | Tarea | Coste |
|---|---|---|
| 1 | Darse de alta en el Apple Developer Program como **individual** (sin D-U-N-S) | 99 USD/año (en moneda local) |
| 2 | Dar de alta la cuenta personal de Google Play + verificar identidad | 25 USD, un solo pago |
| 3 | Apartado de correos o domicilio profesional + número de teléfono no personal para la DSA y el aviso legal | Variable (un apartado de Correos o una línea virtual, pocos €/mes) |
| 4 | Reclutar entre 15 y 20 testers de Android (beta de `PLAN_SALIDA.md`) con un Google Group | 0 € |
| 5 | Pedir el **entitlement de Family Controls (distribución)** para el bundle `es.beshy.whisper` y cada extensión prevista, con texto de caso de uso de bienestar digital | 0 € |
| 6 | Hacer denunciar, bloquear y el filtro de UGC (rama `feature/ugc-moderation`, solo STG) | 4–6 días de desarrollo |
| 7 | TWA con PWABuilder + `assetlinks.json` + modo sin compras → subir a prueba cerrada para que empiece el reloj de 14 días | 1–2 días |
| 8 | Darse de alta en el Small Business Program de Apple (cuando exista la app) y crear la cuenta de RevenueCat | 0 € (gratis hasta 2.500 USD/mes) |
| 9 | Presupuestar un Mac para la Fase B | Mac mini de segunda mano |

**Total en efectivo para empezar:** unos 124 USD + el domicilio y el teléfono de la DSA. Lo crítico, por los tiempos de espera: los 14 días de Play y el entitlement de Screen Time. Las dos esperas empiezan esta semana.

---

## Fuentes

- Apple – Exenciones de cuota: https://developer.apple.com/help/account/membership/fee-waivers/
- Apple – D-U-N-S y alta individual o como organización: https://developer.apple.com/help/account/membership/D-U-N-S/
- Apple – Alta: https://developer.apple.com/programs/enroll/
- Apple – Cumplimiento DSA (estado de comerciante): https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-compliance-information
- MacRumors – Datos de comerciante en la UE: https://www.macrumors.com/2024/08/15/app-store-trader-requirement-eu-october/
- Apple – App Review Guidelines (1.2, 3.1.1, 3.1.3, 4.2, 4.8, 5.1.1): https://developer.apple.com/app-store/review/guidelines/
- Apple Newsroom – Cambios en la UE (agosto de 2026): https://www.apple.com/newsroom/2026/08/apple-announces-changes-for-apps-in-the-european-union/
- 9to5Mac – Nuevos términos de la UE: https://9to5mac.com/2026/08/18/apple-overhauls-app-store-fees-in-the-eu-with-new-unified-terms/
- MacObserver – Tarifas 26/20/15/5: https://www.macobserver.com/news/eu-app-store-terms-october-1-rate-card/
- 9to5Mac – Enlaces externos en EE. UU. (mayo de 2025): https://9to5mac.com/2025/05/01/apple-app-store-guidelines-external-links/
- The Next Web – El Supremo admite el recurso de Apple: https://thenextweb.com/news/supreme-court-apple-epic-contempt-app-store-commission
- Wikipedia – Epic v. Apple: https://en.wikipedia.org/wiki/Epic_Games_v._Apple
- Apple – Small Business Program: https://www.apple.com/newsroom/2020/11/apple-announces-app-store-small-business-program/
- RevenueCat – Comisiones y SBP: https://www.revenuecat.com/blog/engineering/small-business-program
- Costbench – Precios de RevenueCat 2026: https://costbench.com/software/subscription-billing/revenuecat/
- Google – Pruebas para cuentas personales nuevas: https://support.google.com/googleplay/android-developer/answer/14151465?hl=en
- Google – Tasas de servicio desde el 30-06-2026: https://support.google.com/googleplay/android-developer/answer/16954621?hl=en
- Google – Condiciones del EEE: https://support.google.com/googleplay/android-developer/answer/14659200?hl=en
- Google – Política de AccessibilityService: https://support.google.com/googleplay/android-developer/answer/10964491?hl=en
- Google – QUERY_ALL_PACKAGES: https://support.google.com/googleplay/android-developer/answer/10158779?hl=en
- Google – Requisitos de foreground service: https://support.google.com/googleplay/android-developer/answer/13392821?hl=en
- Android – Tipos de FGS: https://developer.android.com/develop/background-work/services/fgs/service-types
- The Hacker News – Android 17 y accesibilidad: https://thehackernews.com/2026/03/android-17-blocks-non-accessibility.html
- TechCrunch – Verificación de desarrolladores de Android: https://techcrunch.com/2025/08/25/google-will-require-developer-verification-for-android-apps-outside-the-play-store/
- Gadget Hacks – Cambios del 30 de septiembre: https://android.gadgethacks.com/news/google-android-sideloading-restrictions-sept-30-explained/
- Bubblewrap CLI: https://github.com/GoogleChromeLabs/bubblewrap/blob/main/packages/cli/README.md
- Bubblewrap – Permiso de notificaciones en Android 13: https://github.com/GoogleChromeLabs/bubblewrap/issues/730
- Vaadin – PWA en Play con Bubblewrap: https://vaadin.com/blog/submitting-a-pwa-to-google-play-store-using-bubblewrap
- PWABuilder iOS (archivado): https://github.com/pwa-builder/pwabuilder-ios-app-store
- MobiLoud – PWA en tiendas en 2026: https://www.mobiloud.com/blog/publishing-pwa-app-store/
- Capacitor – `server.url` en producción: https://github.com/ionic-team/capacitor/discussions/4080
- Capawesome – Actualizaciones en vivo vs. URL remota: https://capawesome.io/blog/the-right-way-to-update-your-capacitor-app-remotely/
- AppSubmitter – Guideline 4.2: https://www.appsubmitter.io/app-rejection-guides/app-store-guideline-4-2-minimum-functionality/
- Apple Forums – Plazos del entitlement de Family Controls: https://developer.apple.com/forums/thread/820811
- Newly – Entitlement de Family Controls: https://newly.app/how-to/family-controls-entitlement
- Opal – Su marco de Screen Time: https://opalapp.com/blog/opals-screen-time-framework
- Opal FAQ: https://opalapp.com/help/why-do-you-need-to-grant-screen-time-api-access
- one sec – Reseña (accesibilidad en Android, Atajos en iOS): https://www.blok.so/resources/one-sec-app-review-does-adding-friction-actually-reduce-screen-time
- Apple Forums – Duración de una Live Activity: https://developer.apple.com/forums/thread/797676
- OneSignal – Live Activities: https://documentation.onesignal.com/docs/en/live-activities
- WWDC26 – Live Activities essentials: https://developer.apple.com/videos/play/wwdc2026/223/
- Expo – Widgets y Live Activities estables (SDK 56): https://expo.dev/blog/ios-widgets-and-live-activities-in-expo
- Expo – Documentación de widgets: https://docs.expo.dev/versions/latest/sdk/widgets/
- expo-apple-targets: https://mintlify.wiki/EvanBacon/expo-apple-targets/targets/complete-list
- Clasificación por edad 2025–2026: https://ptkd.com/journal/app-store-age-ratings-2025-update
