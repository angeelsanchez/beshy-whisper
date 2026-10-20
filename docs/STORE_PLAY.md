# Publicar BESHY Whisper en Google Play (TWA)

Guía paso a paso para Carlos. Complementa `docs/research/ESTUDIO_APPS_NATIVAS.md` (Fase A). Fecha: 2026-10-20.

La app de Android es una **Trusted Web Activity (TWA)**: Chrome a pantalla completa cargando `https://whisper.beshy.es`, sin código propio. Todo cambio de producto se despliega en la web y llega solo a la app. El paquete solo se reconstruye para cambiar iconos, colores, atajos o la versión de Android.

Archivos del repo implicados:

| Archivo | Para qué |
|---|---|
| `public/manifest.json` | Manifest PWA (id, scope, iconos any/maskable/monochrome, atajos, capturas) |
| `public/icons/*.png` | Iconos generados con `mobile/android/generate-icons.mjs` desde `public/logo-bw.svg` |
| `src/app/.well-known/assetlinks.json/route.ts` | Sirve Digital Asset Links desde variables de entorno (404 si faltan) |
| `mobile/android/twa-manifest.json` | Configuración de Bubblewrap |
| `docs/STORE_LISTING.md` | Textos de la ficha de Play |

---

## 0. Qué tiene que estar listo antes (bloqueantes)

1. **PROD tiene que servir el manifest nuevo, los iconos y `assetlinks.json`.** La TWA apunta a `whisper.beshy.es`, no a staging. Requiere desplegar a PROD, que según `CLAUDE.md` solo se hace con tu aprobación explícita. Bubblewrap descarga el manifest desde esa URL al construir.
2. **Política de privacidad sin `[PENDIENTE]`.** `src/app/legal/privacidad/page.tsx` aún tiene "[PENDIENTE: email de contacto]" y "[PENDIENTE: confirmar región del proyecto]". Play exige una URL pública de política de privacidad completa. Lo mismo para el aviso legal (`PLAN_SALIDA` P0-8a).
3. **Estado de comerciante DSA** en Play Console: como la web cobra, eres comerciante. Dirección (vale un apartado de correos), teléfono y email se publican en la ficha. Usa un teléfono y una dirección que no sean los personales.
4. **Denunciar y bloquear usuarios** ya existe (`/api/reports`, `/api/blocks`, panel en `/admin`). Comprueba que los botones son accesibles desde whisper, perfil y DM dentro de la TWA, y que hay un email de soporte visible en la app.
5. **Modo TWA sin compras** (sección 8). Sin esto, Play puede rechazar la app por la política de pagos.
6. **Enlace web de borrado de cuenta.** Play pide una URL pública que explique cómo borrar la cuenta y los datos. El borrado existe en Perfil (`DELETE /api/user/account`), pero no hay página pública. Propuesta: una sección "Eliminar tu cuenta" en `/legal/privacidad` (con ancla) y usar esa URL. Si lo prefieres, una ruta `/eliminar-cuenta`.
7. **Cuenta de demo para los revisores** (sección 7).

---

## 1. Cuenta de desarrollador de Google Play

1. Entra en <https://play.google.com/console/signup> con una cuenta de Google **dedicada** (no tu Gmail personal si puedes evitarlo: el equipo y los emails de la consola irán a ella).
2. Elige tipo de cuenta **Personal** (eres autónomo/particular). Las cuentas de organización necesitan D-U-N-S y quedan exentas de la prueba cerrada, pero no compensa.
3. Paga la cuota única de **25 USD**.
4. **Verificación de identidad**: nombre legal, dirección, teléfono, email de contacto, documento de identidad con foto. Verifica el teléfono y el email de contacto cuando te lo pidan. Suele tardar entre unas horas y unos días.
5. Completa el perfil de pagos solo si vas a cobrar a través de Google (no es el caso: la app no vende nada, ver sección 8).
6. Declara el estado de **comerciante** (DSA) cuando la consola lo pida.

Aviso importante: en cuentas personales creadas después del 13-11-2023, **no puedes pedir acceso a producción** sin haber hecho una prueba cerrada con al menos 12 testers durante 14 días seguidos (sección 6). La prueba interna no cuenta. Empieza el reloj lo antes posible.

---

## 2. Requisitos de herramientas

- Node.js 18 o superior.
- **JDK 17** y **Android SDK**. Bubblewrap ofrece descargarlos él mismo la primera vez (`bubblewrap doctor` revisa que todo esté bien).
- Bubblewrap CLI: `npm i -g @bubblewrap/cli`.

---

## 3. Generar iconos (solo si cambia el logo)

Los iconos ya están en `public/icons/`. Para regenerarlos desde `public/logo-bw.svg`:

```bash
cd /home/beshy/beshy-whisper-staging
SHARP_PATH=node_modules/.pnpm/sharp@0.34.5/node_modules/sharp node mobile/android/generate-icons.mjs
```

Genera `icon-192/512.png` (propósito `any`, fondo `#202020` con el logo `#ECECEC`), `icon-maskable-192/512.png` (logo dentro de la zona segura del 54 %), `icon-monochrome-512.png` (negro sobre transparente, para iconos temáticos de Android 13 y para el icono de notificación) y `badge-monochrome-96.png` (blanco sobre transparente).

Capturas (TODO, ver sección 9): hay que hacerlas a mano.

---

## 4. Construir el paquete con Bubblewrap

Trabaja en una carpeta de **tu máquina** (no hace falta en el servidor). El proyecto Android generado y el keystore no deben commitearse.

```bash
mkdir -p ~/beshy-twa && cd ~/beshy-twa
cp <ruta-al-repo>/mobile/android/twa-manifest.json .
```

### 4.1 Primera vez

```bash
bubblewrap init --manifest=https://whisper.beshy.es/manifest.json
```

Bubblewrap hace preguntas; usa los valores de `twa-manifest.json`:

| Pregunta | Valor |
|---|---|
| Application ID | `es.beshy.whisper` (**no se puede cambiar después de subir el primer paquete**) |
| App name / Launcher name | `BESHY Whisper` / `Whisper` |
| Start URL | `/?source=twa` |
| Display / Orientation | `standalone` / `portrait` |
| Theme / Navigation color | `#202020` |
| Background color | `#ECECEC` |
| Icon / Maskable / Monochrome | `https://whisper.beshy.es/icons/icon-512.png`, `…/icon-maskable-512.png`, `…/icon-monochrome-512.png` |
| Enable notifications | **Sí** (delegación de notificaciones de Chrome: el web push sigue funcionando) |
| Fallback | Chrome Custom Tabs |
| Signing key | Crear una nueva (será la **clave de subida**) |

Si prefieres usar el `twa-manifest.json` del repo tal cual, `bubblewrap update` regenera el proyecto a partir de él (comprueba en tu versión de Bubblewrap que acepta una carpeta sin proyecto previo; si no, usa `init`). Al final de cualquiera de las dos vías, revisa que el `twa-manifest.json` resultante conserva `startUrl: "/?source=twa"` y `enableNotifications: true`.

Antes de construir, confirma el **target SDK**: Play exige apuntar a la API más reciente que pida en ese momento (el estudio indica API 36). Si tu versión de Bubblewrap genera un `targetSdkVersion` inferior, actualiza Bubblewrap (`npm i -g @bubblewrap/cli@latest`, luego `bubblewrap update`) o edita `targetSdkVersion` en `app/build.gradle` del proyecto generado.

### 4.2 Construir

```bash
bubblewrap build
```

Salida: `app-release-bundle.aab` (el que se sube a Play) y `app-release-signed.apk` (para probar en tu móvil con `adb install`).

Para versiones nuevas: sube `appVersionCode` (entero, siempre creciente) y `appVersionName` en `twa-manifest.json`, y ejecuta `bubblewrap update && bubblewrap build`.

---

## 5. Claves de firma y Digital Asset Links

Hay **dos claves distintas**:

| Clave | Quién la guarda | Para qué |
|---|---|---|
| **Clave de subida** (`upload.keystore`, alias `upload`) | Tú | Firma el `.aab` que subes a Play |
| **Clave de firma de la app** | Google (Play App Signing, obligatorio en apps nuevas) | Firma lo que se instala en los móviles |

Guarda `upload.keystore` y sus contraseñas en un gestor de contraseñas **y** en una copia de seguridad cifrada. Si la pierdes puedes pedir un restablecimiento de la clave de subida a Google, pero es lento. No la subas nunca a git (hoy `.gitignore` no excluye `*.keystore`; añádelo si trabajas dentro del repo).

### 5.1 Dónde va el SHA-256

La verificación de la TWA (para que no aparezca la barra de URL de Chrome) compara el SHA-256 del certificado con el que se instaló la app con lo que publica `https://whisper.beshy.es/.well-known/assetlinks.json`.

1. Sube el primer `.aab` a Play Console (prueba interna o cerrada).
2. Play Console → tu app → **Probar y publicar → Configuración → Integridad de la aplicación → Firma de aplicaciones** (App integrity → App signing). Copia el **SHA-256 del certificado de la clave de firma de la app**.
3. Obtén también el de tu clave de subida: `keytool -list -v -keystore upload.keystore -alias upload` (línea `SHA256:`). Sirve para probar con el APK firmado por ti (`adb install`).
4. En el `.env.local` de **PROD** (lo gestionas tú; el repo nunca contiene `.env`):

```
ANDROID_PACKAGE_NAME=es.beshy.whisper
ANDROID_SHA256_CERT_FINGERPRINTS=AA:BB:...:FF,11:22:...:99
```

   Fingerprints separados por comas, formato `AA:BB:CC:...` con 32 pares hexadecimales (la ruta valida el formato y devuelve 404 si algo está mal; se normalizan a mayúsculas y se eliminan duplicados). Pon la clave de firma de Play **y** la de subida.
5. **Reinicia PROD** para que lea el entorno: según `CLAUDE.md`, `pm2 restart` no relee `ecosystem.config.js`; usa `pm2 delete beshy-whisper && pm2 start ecosystem.config.js && pm2 save`, y verifica con `pm2 jlist`. Esto es un cambio en PROD: necesita tu aprobación explícita.
6. Verifica:

```bash
curl -i https://whisper.beshy.es/.well-known/assetlinks.json
# 200, Content-Type: application/json, body con tu package_name y los SHA-256
curl "https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://whisper.beshy.es&relation=delegate_permission/common.handle_all_urls"
```

   Si la ruta devolviera 404 aun con las variables bien puestas, es que Next no sirve la carpeta con punto `src/app/.well-known/`. Alternativa: mover la lógica a `src/app/api/asset-links/route.ts` y añadir en `next.config.ts` un `rewrites` de `/.well-known/assetlinks.json` hacia esa ruta (o un `location` exacto en nginx). El middleware solo actúa sobre `/api/*`, y `/.well-known/` queda fuera de él.
7. Instala el APK/AAB desde Play: no debe verse barra de direcciones. Si sale, la verificación falló (SHA-256 o paquete incorrectos, o el dominio no sirve el JSON).

---

## 6. Prueba cerrada (12 testers × 14 días) y producción

### 6.1 Crear la prueba

1. Play Console → **Probar y publicar → Pruebas → Prueba cerrada** → crear pista.
2. **Lista de testers**: crea una lista de emails (o un Google Group; la lista admite pegar emails y CSV). Cada tester debe usar el email de la **cuenta de Google que tiene en su Android**.
3. Sube el `.aab`, rellena las notas de la versión y publica en la pista. Copia el **enlace de participación** (web de aceptación): cada tester debe abrirlo desde su móvil, **aceptar ser tester** e instalar desde Play.
4. El reloj de 14 días cuenta con **≥ 12 testers apuntados sin interrupción**. Si bajas de 12 el contador se detiene. Apunta a **20-25** testers para que se caigan algunos.
5. Mientras tanto, completa todo el contenido de la app (secciones 7 y 9) y la ficha.
6. Pasados los 14 días: **Panel → Solicitar acceso a producción**. Contesta el cuestionario (cómo reclutaste testers, qué feedback recogiste, qué cambiaste, por qué está lista). Google responde normalmente en unos 7 días.

### 6.2 Estrategia para reclutar testers

Objetivo: 25 apuntados en una semana.

1. **Formulario de captación** (Tally o Google Forms): campo "email de tu cuenta de Google en Android" + casilla "Acepto participar 14 días y no desinstalar la app". Explica en 3 líneas qué es y que es una beta cerrada.
2. **Instagram** (la cuenta de BESHY): un post y 3 stories con enlace al formulario ("Buscamos 20 personas con Android para probar BESHY Whisper dos semanas"), mensaje fijado en la bio durante la campaña, y respuesta directa a quien comente. Mensaje honesto y sin presión.
3. **Email** a los primeros registrados y a quienes ya han pagado (los primeros): un correo breve y personal, no masivo, con CCO. Solo a usuarios cuyo consentimiento para recibir comunicaciones del servicio lo permita (RGPD). Pídeles su opinión: son los que mejor pueden decirte qué falla.
4. **Seguimiento**: día 1 (instalación confirmada), día 3, día 7 y día 13 un mensaje corto de recordatorio de que sigan apuntados y abran la app. Pide feedback con un formulario de 3 preguntas. Los comentarios del cuestionario de producción salen de aquí.
5. Si algún tester quiere salir, reemplázalo enseguida con otro de la lista de espera. Mantén siempre 14+ para amortiguar bajas.
6. No ofrezcas recompensas a cambio de reseñas ni de valoraciones: Play lo prohíbe. Un agradecimiento general (mención, acceso adelantado a novedades) está bien.

---

## 7. Contenido de la app (App content) en Play Console

### 7.1 Política de privacidad

`https://whisper.beshy.es/legal/privacidad` (debe estar completa, ver sección 0).

### 7.2 Acceso a la app (App access)

Elige "Todo o parte de la funcionalidad está restringida" y da instrucciones:

```
BESHY Whisper requiere cuenta para escribir, seguir a otros y usar hábitos.
Inicio de sesión con email y contraseña:
  Email:      <CUENTA_DEMO_EMAIL>
  Contraseña: <CUENTA_DEMO_PASSWORD>
Pasos: abrir la app > "Iniciar sesión" > introducir el email y la contraseña.
La cuenta de demo tiene whispers, hábitos y un sapo de ejemplo.
Alternativa sin cuenta: "Probar como invitado" en la pantalla de inicio permite escribir un whisper.
No hay códigos por SMS ni verificación de dos pasos.
La app no vende nada dentro de la aplicación.
```

TODO para ti: crear la cuenta de demo en PROD con datos de ejemplo (rellenarla para que el feed no esté vacío), que no esté bloqueada por el límite de intentos de login (`auth-lockout`) y que no tenga reCAPTCHA que falle para revisores. Cámbiale la contraseña tras la revisión.

### 7.3 Anuncios

**No** contiene anuncios.

### 7.4 Clasificación de contenido (cuestionario IARC)

Categoría: **Red social / comunicación** (o "Referencia, noticias o educación" si no encaja; en Social tendrás las preguntas de interacción). Respuestas:

| Pregunta | Respuesta |
|---|---|
| Violencia, sangre, miedo | No |
| Contenido sexual o desnudez | No (la app no lo ofrece; prohibido en los Términos) |
| Lenguaje soez | No lo ofrece la app. Hay contenido generado por usuarios, ver abajo |
| Sustancias controladas | No |
| Juegos de azar | No |
| ¿Los usuarios pueden interactuar entre sí? | **Sí** (feed público, seguir, mensajes directos 1:1 con seguimiento mutuo) |
| ¿Los usuarios comparten contenido generado por ellos? | **Sí** (whispers públicos, bio, foto de perfil, chat de iniciativas) |
| ¿Se comparte la ubicación del usuario? | No |
| ¿Hay compras digitales? | **No** dentro de la app de Play (sección 8) |
| Acceso a internet sin restricción / navegador | Es una TWA que abre enlaces externos en Custom Tabs: responde según el cuestionario; no ofrece navegación web libre |
| Mecanismos de moderación | Denunciar contenido, bloquear usuarios, cola de moderación en `/admin` |

El resultado esperado es una clasificación tipo adolescentes (PEGI 12 / Teen) por la interacción entre usuarios. No fuerces las respuestas a la baja: debe coincidir con la política de menores de los Términos (16+).

### 7.5 Público objetivo y contenido

- Grupos de edad: **16-17 y 18+**. No selecciones menores de 16 (evitas la política de Familias). Coherente con `terminos`, apartado 6 ("mayor de 16 años").
- ¿Atrae a niños? **No**.

### 7.6 Otras declaraciones

| Sección | Respuesta |
|---|---|
| Aplicación de noticias | No |
| Apps de salud (Health apps) | Rellénala con honestidad. BESHY es de bienestar y diario personal, no un producto médico ni de salud mental clínica. No hay seguimiento de salud con sensores. Si el formulario ofrece una categoría de "bienestar"/"salud mental general", elígela sin afirmar nada médico. Los textos de la ficha incluyen un aviso de que no sustituye ayuda profesional |
| Funciones financieras | Ninguna |
| Apps de gobierno | No |
| ID de publicidad | **No** usa ID de publicidad |
| Permisos sensibles | Ninguno. Solo `POST_NOTIFICATIONS` (Android 13+) para el push |
| Servicios en primer plano | Ninguno |

### 7.7 Seguridad de los datos (Data safety)

Basado en lo que el código hace de verdad (`src/lib/supabase*.ts`, `push-notify.ts`, `product-events.ts`, `instrumentation-client.ts`, `CookieConsentBanner.tsx`, rutas de `billing`, `legal/privacidad`).

**¿Recopila o comparte datos del usuario?** Sí.
**¿Todos los datos se cifran en tránsito?** Sí (HTTPS + HSTS).
**¿Puedes solicitar el borrado de datos?** Sí: en la app (Perfil > eliminar cuenta, `DELETE /api/user/account`) y por URL web (sección 0, punto 6).

| Categoría de Play | Dato | ¿Recopila? | ¿Comparte con terceros? | Propósito | Opcional |
|---|---|---|---|---|---|
| Información personal | Nombre (nombre y alias) | Sí | No | Funcionalidad de la app, cuenta | No |
| Información personal | Dirección de email | Sí | No | Cuenta y autenticación, comunicaciones del servicio | No |
| Información personal | ID de usuario (id interno, `bsy_id`) | Sí | No | Funcionalidad, cuenta | No |
| Información personal | Otra información (bio) | Sí | No | Funcionalidad | Sí |
| Fotos y vídeos | Fotos (avatar) | Sí | No | Funcionalidad | Sí |
| Mensajes | Mensajes en la app (mensajes directos y chat de iniciativas) | Sí | No | Funcionalidad | Sí |
| Actividad en la app | Otro contenido generado por el usuario (whispers, hábitos, objetivos, manifestaciones, sapos, sesiones de foco) | Sí | No | Funcionalidad | No |
| Actividad en la app | Interacciones en la app (eventos de producto como `whisper_created`, y analítica web solo si aceptas cookies) | Sí | No | Analítica, mejorar la app | Sí (la analítica de Google solo con consentimiento) |
| Salud y forma física | Información de salud: estado de ánimo (humor 8 opciones) y hábitos de bienestar | Sí (se recomienda declarar, por prudencia) | No | Funcionalidad | Sí (el humor es opcional) |
| Información y rendimiento de la app | Registros de fallos y diagnósticos (Sentry) | Sí | No | Análisis, estabilidad | No |
| Identificadores de dispositivo u otros | Token/suscripción de web push | Sí | No | Funcionalidad (avisos), solo si activas notificaciones | Sí |
| Información financiera | Historial de compras (estado de plan/suscripción) | Sí | No | Funcionalidad. Los pagos los hace Stripe en la web y **no** se tocan tarjetas | Sí |

Notas para rellenar el formulario:

- **Compartir**: Supabase (base de datos), Sentry y Stripe actúan como **encargados del tratamiento** que procesan los datos por cuenta de BESHY. Según la definición de Google, el traspaso a proveedores de servicios que procesan los datos en tu nombre **no cuenta como "compartir"**. Google Analytics se carga solo con consentimiento; mantenlo igualmente coherente con tu política (si la política los describe como terceros, declara "Sí" en Actividad en la app > Interacciones).
- **IP**: la IP se usa para limitar peticiones (en memoria, `middleware.ts`) y **se guarda en la tabla de intentos de login** (`src/lib/auth-lockout.ts`, `ip_address`) para el bloqueo por fuerza bruta. Declárala en "Identificadores de dispositivo u otros" o en "Otro" con propósito seguridad y prevención de fraude, y mantenla en la política de privacidad (ya la cita).
- **Sentry Replay** solo se graba al producirse un error, con todo el texto enmascarado y los medios bloqueados.
- El humor y los hábitos podrían considerarse datos de salud. Declararlos es la opción segura frente a una revisión.
- Si Carlos cambia las prácticas (nueva analítica, nuevo SDK), actualiza este formulario **antes** de publicar la versión.

### 7.8 Ficha de la tienda

Ver `docs/STORE_LISTING.md`. Recursos gráficos que exige Play: icono 512 × 512 PNG (usa `public/icons/icon-512.png`), gráfico de funciones 1024 × 500 y entre 2 y 8 capturas de móvil.

---

## 8. Sin compras dentro de la TWA

Política de pagos de Play: la app instalada desde Play **no puede** vender contenido digital (suscripciones Plus/Pro) con una pasarela ajena ni dirigir a pagar fuera sin usar Play Billing o el programa vigente. La decisión (Fase A del estudio) es:

- **La TWA no muestra ninguna interfaz de compra.** El acceso que el usuario haya contratado en la web sí se reconoce al iniciar sesión.
- Tampoco debe haber textos que inciten a contratar fuera ("hazte Pro en la web", precios, "mejora tu plan").
- Los 403 `upgradeRequired` de la API **se siguen devolviendo** (la compuerta del servidor no cambia); en la TWA se muestra solo un aviso neutro ("Esta función no está disponible en tu plan"), sin enlace.

### 8.1 Cómo detectar la TWA

`public/manifest.json` usa `start_url: /?source=pwa` (analítica de la PWA instalada desde Chrome). **No lo uses para ocultar la compra**: una PWA instalada desde Chrome, fuera de Play, sí puede mostrarla. La TWA arranca con `/?source=twa` (definido en `mobile/android/twa-manifest.json`), así que la señal es:

1. `document.referrer` empieza por `android-app://es.beshy.whisper` (solo en la primera carga), o
2. `?source=twa` en la URL de arranque (y en los atajos).
3. Como esas señales se pierden al navegar, hay que **persistir el resultado**: guardarlo en una cookie propia (`bsy_twa=1`, `SameSite=Lax`, de sesión) y en `sessionStorage`. La cookie permite que las páginas de servidor como `/precios` también lo sepan.

Propuesta (no implementada, para otro agente): `src/lib/twa.ts` con `detectTwa(search, referrer)` y `isTwaCookie()` (100 % de tests), hook `useIsTwa()`, y comprobación en servidor con `cookies()`.

### 8.2 Componentes y rutas que deberían cambiar

Ninguno se ha editado. Lista exacta de lo que hoy lleva a comprar o a gestionar la suscripción:

| Archivo | Qué contiene | Cambio en la TWA |
|---|---|---|
| `src/app/precios/page.tsx` | Página de precios | Redirigir a `/feed` o mostrar una página neutra sin precios ni botones |
| `src/components/pricing/PlanCta.tsx` | Botones que llaman a `/api/billing/checkout` y `/portal` | No renderizar |
| `src/components/pricing/PricingTable.tsx` | Tabla de planes y precios | No renderizar |
| `src/components/pricing/FoundersBanner.tsx` | Cupos de fundadores y precio | No renderizar |
| `src/components/pricing/CheckoutStatusBanner.tsx` | Estado del pago tras volver de Stripe | No renderizar |
| `src/components/pricing/PricingConditions.tsx` | Condiciones de la suscripción | No renderizar |
| `src/components/PlanStatusCard.tsx` | Enlace a `/precios` y botón del portal de Stripe (`/api/billing/portal`) | Mostrar solo el plan actual, sin enlace ni portal |
| `src/components/UpgradePrompt.tsx` | Hoja con enlace a `PRICING_PATH` (la usa `src/app/(app)/habits/new/page.tsx`) | Quitar el enlace; mensaje neutro |
| `src/components/InitiativeProGateSheet.tsx` | Enlace a `/precios` | Quitar el enlace |
| `src/components/frogs/LockedNote.tsx` | Enlace a `/precios` (lo usan `FrogWeeklyReview`, `FrogStepTree`, `FrogShareSection`, `FrogHistory`, `FrogReminderSettings`) | Quitar el enlace; texto sin llamada a la acción |
| `src/components/GuidedQuestionsEditor.tsx` | Enlace a `/precios` | Quitar el enlace |
| `src/components/HabitChartsSimple.tsx`, `src/components/CommunityTab.tsx` | Usan `UpgradePrompt` / `InitiativeProGateSheet` | Se corrigen al cambiar esos dos |
| `src/lib/upgrade.ts` | `PRICING_PATH` | Punto central: exponer un helper que devuelva `null` en la TWA y que los componentes usen para decidir si pintan el enlace |
| `src/components/landing/LandingFooter.tsx`, `src/components/landing/CTASection.tsx` | Enlaces a `/precios` | Ocultar (la landing también se ve en la TWA antes de iniciar sesión) |
| `src/app/(app)/profile/page.tsx` | Contiene `PlanStatusCard` | Se corrige con `PlanStatusCard` |
| `src/app/sitemap.ts`, `src/app/robots.ts` | Listan `/precios` | Sin cambio (son para buscadores) |

Servidor (opcional, defensa en profundidad): rechazar `/api/billing/checkout` y `/portal` si llega la cookie `bsy_twa=1` (implementado). No es suficiente por sí solo, porque la política se refiere a lo que ve el usuario.

---

## 9. Pendientes (TODO) antes de enviar

- [ ] **Capturas de pantalla.** No hay ninguna válida: las de `docs/screenshots/` son del diseño antiguo (marrón, con trofeos). Hay que hacerlas con el diseño actual (blanco/gris/negro) y guardarlas en `public/screenshots/` con **estos nombres**, que `manifest.json` ya referencia:
  - `phone-1-escribir.png`, `phone-2-habitos.png`, `phone-3-foco.png`: 1080 × 1920
  - `wide-1-escribir.png`: 1920 × 1080
  Para Play sube además 2 a 8 capturas de móvil (puedes reutilizar las mismas) y un **gráfico de funciones de 1024 × 500**.
  Hasta que existan, esas URLs devuelven 404: no rompe nada, el navegador las ignora.
- [ ] Icono de notificación: `public/sw.js` usa `badge: '/icon-192.png'` a color. Android espera un icono monocromo; cambiar a `/icons/badge-monochrome-96.png`.
- [ ] Los iconos `/icon-192.png`, `/icon-512.png` y `/apple-touch-icon.png` (marrón y crema) siguen siendo los del diseño antiguo; el manifest ya apunta a los nuevos de `/icons/`. Valorar actualizar `layout.tsx` (`apple-touch-icon`) y `sw.js` para unificar.
- [ ] Rellenar `[PENDIENTE]` de privacidad, aviso legal y términos.
- [ ] Crear la cuenta de demo (7.2).
- [ ] Ejecutar `bubblewrap build`, subir el `.aab`, copiar el SHA-256 de Play, ponerlo en las variables de entorno de PROD y reiniciar (sección 5).
- [ ] Implementar el modo TWA sin compras (sección 8) y desplegarlo a PROD **antes** de subir a producción.
- [ ] Ignorar `*.keystore` y la carpeta del proyecto Android generado en `.gitignore`.
- [ ] Probar en un Android real: inicio de sesión con Google y con email, push (permiso en Android 13+), atajos del icono, cambio entre claro y oscuro, enlaces externos.

---

## 10. Después de publicar

- Cada actualización de la web llega sin pasar por Play. Solo hay que subir un `.aab` nuevo si cambias Bubblewrap/iconos/atajos o Play exige un target SDK nuevo (suele ser una vez al año).
- Si cambias el dominio, el paquete o la clave: actualiza `assetlinks.json` (variables de entorno) **antes**.
- Revisa el panel "Android vitals" (cierres y ANR) y las valoraciones semanalmente durante el primer mes.
