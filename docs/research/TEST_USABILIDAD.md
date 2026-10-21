# Test de usabilidad en STG: tres personas nuevas

**Fecha:** 21-10-2026, 10:40–11:30 (Europe/Madrid, franja de DÍA)
**Entorno:** `https://staging.whisper.beshy.es` (rama `feature/launch-readiness`, commit `4515a27`), Stripe en modo test, bypass de reCAPTCHA para el registro.
**Herramienta:** Playwright 1.58.2 + Chromium. Móvil a 375×812 (isMobile, hasTouch, DPR 2, `es-ES`); una pasada a 1280×800 y una pasada de tema noche. axe-core 4.11 sobre 12 páginas.
**Cuentas:** `qa-ux-lucia-*`, `qa-ux-marcos-*`, `qa-ux-ana-*` y `qa-ux-bruno-*` (segunda cuenta de Ana), todas `@beshy.test`. Las cuatro se registraron por `POST /api/auth/register` y entraron por `/login` como una persona normal. Al final se eliminaron desde Perfil → Privacidad → Eliminar mi cuenta. Las cuatro respondieron `204` y después ya no se podía entrar ("Credenciales incorrectas").
**Ojo:** durante el test el checkout de STG tenía cambios sin commitear de otra línea de trabajo (`src/components/onboarding/`, `useWhisperDraft`, `FocusAbandonedSheet`, piezas del pueblo…). Los hallazgos se refieren al build que estaba **en ejecución**. Algunos (onboarding, borrador, abandono del foco) quizá estén ya en curso: hay que comprobarlos de nuevo tras desplegar.
**Capturas:** `docs/research/usabilidad-capturas/` (25 PNG; los nombres se citan como `[NN]`).

> Resumen para el fundador: lo básico funciona. Escribir, foco, sapo, hábitos, pago, portal, DM, follow, bloqueo y borrado de cuenta funcionan de principio a fin, y axe no encuentra ninguna violación WCAG A/AA. Los fallos graves no están en "botones rotos". Están en **confianza y dinero**: el formulario de soporte es falso, el texto contractual manda a un "Contacto" que no existe, y un usuario que paga Pro antes de escribir su primer whisper pierde sin saberlo el Pro gratis de por vida que la propia página de precios le ofrecía justo encima del botón de pagar. Después viene una primera experiencia que no explica nada y una pastilla de foco que tapa títulos.

---

## 1. Lucía, 22 años, estudiante con ansiedad por el móvil

**Misión:** entender la app en 30 s, escribir su primer whisper en modo guiado, sesión de foco de 25 min eligiendo edificio, ver crecer el pueblo y comerse un sapo.

| # | Paso | Resultado | Captura |
|---|------|-----------|---------|
| 1 | Llega a la landing (1,5 s de carga) | El hero se entiende: "red social productiva, sin dopamina, un whisper por franja". **Pero no menciona foco, sapo ni pueblo**, que son lo diferencial. La landing mezcla "whisper" y "susurro", y "Empieza en 30 segundos" convive con "En total, unos 12-28 minutos al día". El banner de cookies tapa el pie del hero. | [01] |
| 2 | Login por UI | Funciona. **De pulsar "Entrar" a ver el feed pasan 6–11 s** (8,6 s, 6,5 s, 10,8 s, 6,0 s en las cuatro cuentas). El logo del login ("Bw" con ondas) no es el de la landing ("W") ni el de la cabecera ("Whisper"). | — |
| 3 | Primer arranque | Cae directamente en el feed. Ve un único post de un desconocido ("Prueba e2e publica", datos de STG) sin bienvenida, sin explicación y sin primer paso sugerido. **El banner de cookies tapa la barra de navegación inferior** hasta que lo cierra. Solo un punto negro sobre "Crear" insinúa qué hacer. En 30 s Lucía no sabe que existen el foco, el sapo ni el pueblo. | [02] |
| 4 | Crear → Modo guiado | Aparecen tres bloques ("Tres cosas por las que doy gracias", "Qué haría que hoy fuera un gran día", "Mi afirmación de hoy") con **líneas en blanco sin número ni placeholder**. "Modo guiado" parece un enlace, no un interruptor, y la elección se recuerda sin avisar. El selector de ánimo está escondido en "Más opciones" y solo tiene etiquetas en masculino (Tranquilo, Agradecido, Ansioso, Cansado…). | [03] |
| 5 | Publicar ("Susurrar") | Se publica: aparece "Guardando…" y el formulario se vacía. **No hay confirmación visible** (ni toast ni "publicado"). La cabecera sigue diciendo "Aún no has compartido tus whispers de hoy" hasta que recarga. En consola hay un `400` porque se consultan likes con un id optimista `temp-…`. | — |
| 6 | Vuelve a Crear | **El formulario "Whisper de la mañana" sigue abierto y vacío.** Si escribe otro, al pulsar "Susurrar" sale "Ya has publicado un susurro diurno hoy." y lo escrito no sirve. Para una usuaria ansiosa es perder lo que acaba de escribir. | [04] |
| 7 | Hoy → Foco | La lista "¿Qué quieres construir?" (Biblioteca, Escuela, Taller, Estudio de artista, Plaza) es clara y bonita. "Solar · falta 1 h para el nivel 1" es jerga: "solar" se puede leer como energía solar. "Hoy, 0 min de 4 h que cuentan" no se entiende. | — |
| 8 | Empezar (Escuela, 25 min) | Pantalla limpia con un contador grande, "Pausar", "Terminar" y "Abandonar sesión". **"Terminar" es el botón principal (negro) desde el segundo 1.** | — |
| 9 | Navega a Feed / Pueblo / Perfil | La pastilla "Escuela · 24:56" acompaña bien en el Feed, donde se integra en la cabecera [05]. **En Pueblo tapa el título "Tu pueblo"** [06], **en Perfil tapa el avatar** [07] y en Hoy roza el título. Tocar la pastilla abre `/focus`, una segunda pantalla de foco distinta de la pestaña Foco de Hoy. | [05][06][07] |
| 10 | Pausar / Reanudar | Funciona. La pastilla cambia a "Escuela · en pausa". No dice cuánto puede durar la pausa. Al volver a `/habits` se abre siempre la pestaña Hábitos, no Foco: el estado de las pestañas no va en la URL. | — |
| 11 | "Terminar" a los ~30 s | **Termina en el acto, sin confirmar.** La hoja dice "Menos de un minuto: esta vez no suma." y a la vez pide "¿En qué has trabajado? (quedará como placa en tu escuela)": promete una placa por una sesión que no ha contado. | [08] |
| 12 | Otra sesión, "Terminar" a los 66 s | "Tu biblioteca ha crecido: +1 min · Ver tu pueblo". Bien. Al guardar la placa la hoja se cierra **sin confirmación**. | — |
| 13 | "Abandonar sesión" | Confirmación en línea ("¿Abandonar? No contará." / "Sí, abandonar" / "Seguir"). Bien resuelto. | — |
| 14 | Pueblo | "Cómo se construye" en tres pasos es claro. **El dibujo es diminuto a 375 px**: el +1 min y el andamio no se distinguen a simple vista. **Mientras hay una sesión en marcha, la tarjeta sigue ofreciendo "Empezar a construir".** "Visitas" viene **activado por defecto**. La pestaña "Lista" es la que de verdad explica el estado ("Biblioteca: cimientos, con andamio · 1 min de foco"). | [09] |
| 15 | Sapo | Bien explicado en la pestaña Sapo ("La tarea que más evitas, primero…"); en la tarjeta de Hábitos no se explica qué es un "sapo". El campo "Primer paso de 2 minutos" solo aparece tras escribir el título; antes, "Nombrar sapo" está deshabilitado sin explicar por qué. **No hay temporizador de 2 minutos**: el "paso de 2 min" es un círculo que se marca a mano. | [10] |
| 16 | Marcar paso y "Me lo he comido" | "Primer paso hecho. Eso ya cuenta como victoria." Bien. Tras "Me lo he comido", **la página se queda abajo y la confirmación "Sapo comido." queda fuera de la vista**. Siguen visibles "¿Qué te frena?" y "Trocéalo", que ya no aplican. "Tu semana hasta hoy" decía "aún no has nombrado ningún sapo" justo después de nombrarlo, y después se quedó vacía. | [11] |
| 17 | Perfil | Le sale **"Pro · Fundador: Pro de por vida"** sin haber recibido nunca ningún aviso (lo ganó al publicar su primer whisper). Su CTA principal es "Ver planes", que no tiene sentido para alguien con Pro de por vida. "Fundador" va en masculino. | — |

**Funcionó:** publicar, foco con pausa/reanudar/abandonar, crecimiento del edificio y sapo completo.
**Falló:** onboarding inexistente, falta de confirmaciones al publicar, guardar la placa y comer el sapo, la pastilla tapando contenido, "Terminar" sin confirmación y un formulario de Crear que invita a escribir lo que luego rechaza.

---

## 2. Marcos, 35 años, quiere hábitos y paga si vale la pena

**Misión:** 3 hábitos con el asistente, intentar un 4.º, entender /precios, pagar Pro mensual con 4242…, valorar la página posterior al pago y el portal.

| # | Paso | Resultado | Captura |
|---|------|-----------|---------|
| 1 | Registro y login | Plan **Base · Plan gratuito**. No tiene prueba de 14 días: la prueba y la plaza de fundador se activan al publicar el primer whisper, y nada en la app se lo dice. | — |
| 2 | Asistente, hábito 1 (Ejercicio) | El paso 1 de 3 (plantillas por categoría) está bien. El paso 2 obliga a rellenar "¿Después de qué? *" y "¿Qué harás? *" (intención de implementación). Es útil, pero es fricción y repite el nombre. **Los días van D L M X J V S (empieza en domingo).** Los iconos se leen en inglés con lector de pantalla ("dumbbell", "bed-double", "footprints"…). | [12] |
| 3 | Hábito 3 (Lectura) | Se queda en "Guardando…" más de 2,5 s, aunque al final se crea. | — |
| 4 | Hábito 4 (Caminar) | **El asistente deja completar los 3 pasos y solo al pulsar "Crear hábito" devuelve un 403.** La hoja "Esta función es de Plus/Pro – Tu plan permite hasta 3 hábitos activos" llega tarde y con un titular impreciso: no es una función, es un cupo. | [13] |
| 5 | /precios | Se entiende rápido: Base 0 €, Plus 5,99 €/mes, Pro 6,99 €/mes. "Por poco más que Plus" funciona. Problemas: **"Fundadores: quedan 20 de 25 plazas – las primeras 25 personas en activar su cuenta (publicar su primer whisper) consiguen Pro gratis de por vida"** aparece justo encima de los botones de pago, y la página no avisa de que **pagar antes de publicar te deja fuera** (ver P0-2). La página está abierta en "Anual" por defecto. Con "Mensual" seleccionado sigue diciendo "**Por 5 € más al año**, Pro lo tiene todo". La tabla comparativa repite "Base / Plus / Pro" en cada una de ~35 filas, así que en móvil es interminable. /precios no tiene navegación de la app: un usuario con sesión solo sale con el botón Atrás. "Contacto: Desde tu perfil → Notificaciones → Contacto" **no existe** (ver P0-1). Los importes mezclan "39,99€/año" y "5,99 €". | [14][15] |
| 6 | Suscribirme a Pro (mensual) | Stripe Checkout se abre bien: casilla de términos con desistimiento proporcional, 6,99 € por mes y "Entorno de prueba". El país de facturación salió **DE** por geolocalización, y con él el botón alemán "Suscribirse con obligación de pago". Pago con 4242 → vuelta a la app en 9,8 s. | — |
| 7 | Página posterior al pago | "Ya tienes Pro · Se renueva el 21 de noviembre de 2026", 4 ventajas, "Empezar", "Ver tu pueblo" y "Te llevamos a Hoy en 6 s · Quedarme aquí". Está bien. Echo en falta el importe y "te hemos enviado el recibo". **El hábito que intentaba crear se ha perdido** y tiene que rehacer el asistente. | [16] |
| 8 | Pro visible | El Perfil muestra "Pro · Activo · se renueva el…" y "Gestionar suscripción". El 4.º hábito ya se crea. Discreto y coherente con la línea "sin dopamina". | [17] |
| 9 | Gestionar suscripción | El portal de Stripe abre en 3,4 s en español, con Visa ••4242, factura pagada, cancelar y actualizar. "Volver a…" devuelve a `/profile` sin ningún mensaje de que todo sigue bien. | — |

**Funcionó:** el asistente (salvo el límite tardío), checkout, webhook/entitlements al instante, página de confirmación y portal.
**Falló:** la trampa fundador/pago, el límite descubierto al final, el texto anual en vista mensual, el enlace de contacto inexistente y el trabajo perdido tras el pago.

---

## 3. Ana, 41 años, social

**Misión:** seguir a otra persona de test (Bruno), follow mutuo, DM, visitar su pueblo, dejar nota, denunciar y bloquear.

| # | Paso | Resultado | Captura |
|---|------|-----------|---------|
| 1 | Buscar "Bruno" (lupa de la cabecera) | Funciona ("1 usuario encontrado"). **Hay dos botones de borrar** (la X azul nativa de `type=search` y la X propia) y un hueco vacío a la izquierda del texto, donde debería ir la lupa. | [18] |
| 2 | Seguir | Funciona. Bruno **no recibe ningún aviso dentro de la app** (no hay centro de actividad; el push está apagado en STG). Solo lo ve si abre su perfil y su lista de seguidores. | — |
| 3 | Perfil de Bruno antes del follow mutuo | Los botones "Siguiendo", "Enviar mensaje", "Su pueblo" y "…" van apretados: el texto parte en dos líneas y el borde izquierdo queda a ~8 px. "1 Seguidores" está en plural. **"Enviar mensaje" no hace nada visible** (el servidor responde 403 y no se ve ningún mensaje). "Su pueblo" lleva a una pantalla de error ("Solo puedes visitar pueblos de amigos que también te siguen"). Los dos deberían salir deshabilitados con una explicación. | [19][20] |
| 4 | Bruno la sigue (desde su lista de seguidores) | Funciona. El contador de "Siguiendo" de la cabecera de Bruno no se actualiza hasta que recarga. | — |
| 5 | DM | Se abre `/messages?chat=…` con "Inicia la conversación con Bruno". El mensaje se envía con Enter y aparece al instante con la hora. **El botón de enviar se ve gris (como deshabilitado) aunque haya texto.** Bruno ve "Mensajes, 1 mensaje sin leer" en la cabecera. | — |
| 6 | Visitar su pueblo | **El título es "Pueblo de BSY046"** (el código, no "Bruno"). Un pueblo vacío no tiene mensaje del tipo "Bruno aún no ha construido nada". No hay vuelta al perfil de Bruno y la pestaña "Pueblo" queda marcada como si fuera el suyo. | [21] |
| 7 | Dejar nota | "Déjale una nota en el buzón · 0/140 · una nota al día" → "Hoy ya le has dejado una nota." Bien. Bruno la ve en el buzón **firmada "BSY047"**, no "Ana", y el icono del buzón no marca que haya una nota nueva. | — |
| 8 | Denunciar | Hoja clara (Spam/Acoso/Contenido inapropiado/Suplantación/Otro + detalles), que avisa de que "Bruno no sabrá que lo has denunciado" y confirma con "Gracias. Revisaremos tu denuncia." **No ofrece bloquear a continuación.** | — |
| 9 | Bloquear | La confirmación explica bien las consecuencias. Después, su perfil muestra "No puedes ver este perfil · Desbloquear". El bloqueo **funciona en ambos sentidos**: desaparecen sus whispers del feed, el DM desaparece para los dos, la búsqueda no lo encuentra y el buzón de Bruno queda vacío. | — |

**Funcionó:** follow, follow mutuo, DM, nota, denuncia y bloqueo completo y simétrico.
**Falló:** el feedback antes del follow mutuo, la identidad (BSY0xx frente a nombre) en feed, pueblo y buzón, la falta de avisos dentro de la app y el layout apretado del perfil ajeno.

---

## 4. Revisiones transversales

- **Temas día/noche** [25]: el tema noche se ve bien en Feed, Crear, Hoy, Pueblo, Perfil, Precios y Foco, sin problemas de contraste. **No hay ningún control para elegir el tema**: `ThemeContext` acepta `day/night/auto`, pero ningún componente llama a `setTheme`, así que solo cambia según la hora.
- **Accesibilidad:** axe-core (WCAG 2 A + AA) con **0 violaciones** en `/`, `/login`, `/feed`, `/create`, `/habits`, `/habits/new`, `/focus`, `/pueblo`, `/profile`, `/search`, `/messages` y `/precios` (tema día). En escritorio se ve el anillo de foco y las pestañas de Hoy usan `role="tab"`. Pegas: los iconos tienen nombres en inglés, la etiqueta accesible de la pastilla congela la hora ("…24:25. Abrir foco"), "Crear, 1 whispers pendientes" y "1 seguidores" tienen fallos de concordancia, y la barra lateral de escritorio solo tiene iconos, sin texto visible.
- **Carruseles / scroll horizontal:** no hay ninguno. `scrollWidth = 375` en todas las páginas medidas y /precios no desborda.
- **Hojas tapadas por la navegación:** no hay ninguna. Las hojas de fin de foco, paywall, denuncia, bloqueo, buzón y eliminar cuenta quedan por encima de la barra. Lo que sí tapa contenido es la **pastilla de foco** (P1-2) y el **banner de cookies** (P2).
- **Estados vacíos:** Mensajes ("No tienes conversaciones · Envía un mensaje a alguien que sigas y te siga") y Siguiendo ("Todavía no hay whispers de quienes sigues" + "Buscar personas a las que seguir") están bien. "Aún no tienes hábitos." es pobre (no tiene CTA principal ni sugerencias). Grupos ("No hay iniciativas comunitarias por ahora.") se queda corto. Un pueblo ajeno vacío no tiene ningún texto.
- **Escritorio 1280×800** [24]: coherente, columna centrada. La pastilla va arriba a la derecha y no tapa nada. Barra lateral solo con iconos.
- **Consola:** en todas las páginas hay un `401 HEAD /rest/v1/entries?select=count` que se registra como `[ERROR] Database connection error` (por tanto va a Sentry en cada visita) y un `[ERROR] Error checking name status: Failed to fetch` al entrar.
- **Borrado de cuenta** [23]: el diálogo es claro (escribir ELIMINAR + contraseña, avisa de que cancela la suscripción y de que se conservan los datos de facturación). Tras borrar, **te deja en la landing sin ningún mensaje**. Los campos son grises y parecen deshabilitados. La lista de lo que se borra no menciona pueblo, sapos ni sesiones de foco. No pude comprobar desde Stripe que la suscripción de Marcos quedara cancelada (no usé las claves).

---

## 5. Hallazgos ordenados

### P0: bloquean el lanzamiento (dinero, confianza o requisito legal)

**P0-1. El soporte es falso y el "Contacto" contractual no existe**
- **Dónde:** landing → FAQ → "Contactar soporte" (`src/components/ContactForm.tsx`) y /precios → Condiciones → Contacto (`src/components/pricing/PricingConditions.tsx:58`).
- **Reproducir:** en `/`, pulsar "Contactar soporte", rellenar y enviar. Después, en /precios, leer "Contacto".
- **Esperado:** el mensaje llega a alguien, y existe una vía real de contacto (necesaria para desistimiento y reclamaciones).
- **Actual:** el formulario simula el envío con `setTimeout` (no se hace ningún POST), dice que se ha enviado y se cierra. Muestra literalmente **`your@email.com`** como dirección de soporte [22]. Las condiciones mandan a "Perfil → Notificaciones → Contacto", y en el panel de Notificaciones no hay ningún "Contacto" (en el código solo aparece en ese texto).
- **Arreglo:** un endpoint `POST /api/contact` (Zod + rate limit) que guarde y/o mande un email a una dirección real, o como mínimo quitar el formulario y poner un `mailto:` real. Añadir "Contacto" en Perfil y corregir el texto de las condiciones y de los Términos.

**P0-2. Pagar antes de publicar te quita el Pro de fundador sin avisar**
- **Dónde:** /precios (bloque Fundadores) + `activateUser` en `src/lib/entitlements.ts` (`if (existing) return false` antes de `tryGrantFounder`).
- **Reproducir:** con una cuenta nueva sin whispers, ir a /precios ("quedan 20 de 25 plazas") y pagar Pro mensual. Mientras tanto, Bruno publica su primer whisper y la cifra baja a 19.
- **Esperado:** si quedan plazas, avisar antes de cobrar ("Publica tu primer whisper y Pro te sale gratis de por vida"), o conceder la plaza igualmente y reembolsar o cancelar la suscripción.
- **Actual:** Marcos pagó 6,99 € al mes con 19 plazas gratis de por vida libres y ya no puede optar a ninguna, porque con una suscripción existente la activación ya no concede la plaza. Lucía, en cambio, recibió el Pro de por vida **sin ningún aviso**. Lo descubrió en Perfil, como "Fundador". Esto acaba en una reclamación o un contracargo en cuanto alguien lo compare.
- **Arreglo:** en `/api/billing/checkout`, si `founders.enabled && remaining > 0 && !activated`, bloquear el checkout con un aviso y un CTA "Escribe tu primer whisper". Además, un momento de celebración al ganar la plaza (pantalla o hoja "Eres fundadora nº X: Pro de por vida"), con el texto en femenino o neutro.

### P1: harán que la gente se vaya o se queje

**P1-1. No hay onboarding: la app no explica para qué sirve**
- **Dónde:** login → `/feed` [02] y landing [01].
- **Reproducir:** registrarse y entrar.
- **Esperado:** en 30 s, qué hago aquí (escribir, foco, sapo, pueblo) y un primer paso.
- **Actual:** un feed con un post de un desconocido y un banner de cookies que tapa la barra de navegación. La landing no nombra foco, sapo ni pueblo.
- **Arreglo:** tres pantallas o una sola hoja en el primer login ("Escribe → Concéntrate → Mira crecer tu pueblo"), con CTA a Crear. Después de publicar, sugerir "Haz tu primer foco de 25 min". Añadir a la landing una sección con el pueblo.

**P1-2. La pastilla de foco tapa títulos y el avatar**
- **Dónde:** `/pueblo`, `/profile` y `/habits` con una sesión activa [06][07].
- **Reproducir:** empezar un foco e ir a Pueblo o Perfil.
- **Esperado:** que la pastilla tenga su propio espacio (como en el Feed, dentro de la cabecera [05]).
- **Actual:** queda flotando encima de "Tu pueblo" y del avatar.
- **Arreglo:** reservar `padding-top` en las páginas sin cabecera mientras haya sesión, o una barra fina fija con la pastilla en todas las páginas.

**P1-3. "Terminar" acaba la sesión al instante y la hoja se contradice**
- **Dónde:** Foco en marcha [08].
- **Reproducir:** empezar 25 min y pulsar "Terminar" antes de 1 min.
- **Esperado:** "¿Terminar ya? Llevas 0:30 de 25:00" con Seguir/Terminar, y que no se pida la placa si no ha contado.
- **Actual:** termina sin confirmar, dice "esta vez no suma" y aun así ofrece "quedará como placa en tu escuela". Además "Terminar" es el botón negro principal desde el segundo 1.
- **Arreglo:** que el botón principal sea "Pausar"; confirmación en línea como la de "Abandonar"; ocultar la placa si la sesión dura menos de 1 min.

**P1-4. Crear sigue ofreciendo el whisper de la franja ya publicada**
- **Dónde:** `/create` tras publicar el de la mañana [04].
- **Reproducir:** publicar, volver a Crear, escribir y pulsar "Susurrar".
- **Esperado:** "Ya has escrito esta mañana. Tu whisper de la noche se abre a las HH:MM" y el formulario cerrado.
- **Actual:** formulario vacío y listo. El rechazo ("Ya has publicado un susurro diurno hoy.") solo aparece después de escribir.
- **Arreglo:** comprobar la franja al montar la página y mostrar un estado de "hecho" con el whisper publicado y la hora de la siguiente franja.

**P1-5. El límite de hábitos se descubre al final del asistente**
- **Dónde:** `/habits/new`, cuarto hábito en Base [13].
- **Reproducir:** con 3 hábitos activos, pulsar "Nuevo hábito" y completar los 3 pasos.
- **Esperado:** aviso al pulsar "Nuevo hábito" (o en el paso 1): "Base permite 3. Archiva uno o mejora".
- **Actual:** un 403 al pulsar "Crear hábito", con la hoja "Esta función es de Plus/Pro". Después de pagar, el hábito no se guarda y hay que rehacerlo.
- **Arreglo:** mirar el cupo con `getEntitlements` antes de abrir el asistente; que el titular diga "Has llegado a 3 hábitos"; guardar el borrador en `sessionStorage` y recuperarlo al volver del checkout.

**P1-6. Fallos silenciosos antes del follow mutuo**
- **Dónde:** perfil ajeno → "Enviar mensaje" / "Su pueblo" [19][20].
- **Reproducir:** seguir a alguien que no te sigue y pulsar "Enviar mensaje".
- **Esperado:** botones deshabilitados con "Disponible cuando Bruno te siga".
- **Actual:** el DM devuelve 403 sin que se vea nada; "Su pueblo" lleva a una pantalla de error.
- **Arreglo:** pasar al cliente si el follow es mutuo, renderizar los botones como deshabilitados con una explicación y mostrar el error de `/api/messages/start` si llega a fallar.

**P1-7. Login lento**
- **Dónde:** `/login` → feed.
- **Reproducir:** entrar con email y contraseña.
- **Esperado:** menos de 2–3 s, con estado de carga.
- **Actual:** 6,0–10,8 s en 4 de 4 intentos.
- **Arreglo:** medir `authorize` (bcrypt cost 12 + `getEntitlements` + check-lockout en serie), paralelizar o cachear, y mostrar "Entrando…" en el botón.

**P1-8. Ruido de errores en cada visita**
- **Dónde:** todas las páginas con sesión.
- **Reproducir:** abrir cualquier página con la consola abierta.
- **Esperado:** consola limpia.
- **Actual:** `401 HEAD /rest/v1/entries?select=count` → `logger.error('Database connection error')` en cada visita (son eventos de Sentry). Hay un `400` en `likes?entry_id=in.(temp-…)` tras publicar y un "Error checking name status: Failed to fetch" al entrar.
- **Arreglo:** quitar o arreglar el ping anónimo a `entries` (RLS lo rechaza), filtrar los ids `temp-` antes de consultar likes y no registrar como error un `fetch` abortado por la navegación.

### P2: pulido, coherencia y textos

1. **Sin confirmaciones** al publicar un whisper, guardar la placa, volver del portal ni tras borrar la cuenta (te deja en la landing sin mensaje). Arreglo: una línea de estado discreta ("Publicado · 10:42").
2. **Sapo:** "Sapo comido." queda fuera de la vista [11]; se siguen mostrando "¿Qué te frena?" y "Trocéalo" después de comerlo; "Tu semana hasta hoy" sale desactualizado o vacío; el "paso de 2 min" no tiene temporizador; "Nombrar sapo" está deshabilitado sin explicar que falta el primer paso; la tarjeta de Hábitos no explica qué es un sapo. Arreglo: hacer scroll a la confirmación, colapsar las herramientas al comerlo, refrescar el resumen semanal y añadir un botón "Empezar 2 min" con cuenta atrás.
3. **Pueblo:** el dibujo es demasiado pequeño en móvil para notar el progreso [09]; ofrece "Empezar a construir" con una sesión activa; "Visitas" viene activado por defecto (va contra security by default y no encaja con la persona ansiosa); jerga ("Solar", "4 h que cuentan"). Arreglo: que el zoom se aplique al edificio que ha cambiado, cambiar el CTA a "Volver a tu sesión", poner "Visitas" desactivado por defecto y reescribir los textos ("Parcela vacía · 1 h para el primer nivel", "Hoy: 1 min de un máximo de 4 h").
4. **Identidad incoherente:** el feed, el título del pueblo ajeno [21] y la firma del buzón muestran "BSY046/BSY047", mientras el perfil y los DM muestran "Bruno" y "Ana". Arreglo: decidir (anónimo o con nombre) y aplicarlo en todas partes. Si es anónimo, que el perfil no revele el nombre.
5. **/precios:** "Por 5 € más al año" aparece también con Mensual (son 1 €/mes) [15]; la tabla es interminable en móvil porque repite "Base/Plus/Pro" en cada fila; no hay navegación de la app; mezcla "39,99€" y "5,99 €" (la norma es "5,99 €"); "Revisión semanal" y "Edificios especiales" son de Pro pero no salen en la tarjeta de Pro. Arreglo: un texto por periodo, la tabla en acordeón por grupo con cabecera fija y enlace "← Volver a la app" si hay sesión.
6. **Perfil ajeno:** botones apretados y partidos en dos líneas a 375 px, a 8 px del borde [19]. Arreglo: rejilla de 2×2 o iconos con etiqueta debajo.
7. **Buscar:** dos botones de borrar y hueco sin icono [18]. Arreglo: `appearance:none` en `::-webkit-search-cancel-button` o `type="text"`, y renderizar la lupa.
8. **Avisos dentro de la app:** no hay centro de actividad (nuevo seguidor, nota en el buzón). El buzón no marca las notas nuevas. Arreglo: un punto en el icono del buzón y un listado sencillo de actividad (sin contadores llamativos).
9. **Asistente de hábitos:** la semana empieza en domingo (D L M X J V S); en España empieza en lunes. Los iconos se leen en inglés con lector de pantalla. Los campos de intención son obligatorios. El botón "Volver" es `type="submit"`. Arreglo: semana L→D, `aria-label` en español desde `icon-map.ts`, intención opcional con plantilla sugerida y `type="button"`.
10. **Terminología:** whisper/susurro/"Susurrar"; mañana/diurno/Día; Grupos/iniciativas/Comunidad (CLAUDE.md dice "Comunidad" y la pestaña dice "Grupos"); partner/compañero/"partner de accountability". Concordancia: "1 Seguidores", "Crear, 1 whispers pendientes". El ánimo solo tiene formas en masculino. Arreglo: un glosario único y `Intl.PluralRules` o un helper `plural()`.
11. **Landing:** se contradice ("Empieza en 30 segundos", "15-20 minutos diarios bastan", "En total, unos 12-28 minutos al día"); hay tres logos distintos (landing, login y cabecera); el banner de cookies tapa la barra de navegación en el primer arranque y el pie del hero. Arreglo: una única promesa de tiempo, un único logo y un banner compacto que deje libre la barra.
12. **Tema:** no se puede elegir día o noche (`setTheme` no se usa en ninguna parte). Arreglo: un selector Auto/Día/Noche en Perfil.
13. **Hoy:** el estado de las pestañas no va en la URL (al volver se abre siempre Hábitos); hay dos pantallas de foco (`/habits` → Foco y `/focus`). Arreglo: `?tab=foco` y una sola vista de foco.
14. **Checkout:** el país sale DE por geolocalización y con él el texto alemán "obligación de pago". Arreglo: pasar `locale: 'es'` y, si es posible, el país del cliente (ES) al crear la sesión.
15. **Página posterior al pago:** falta el importe y la mención del recibo [16]. Arreglo: "6,99 €/mes · recibo enviado a tu email".
16. **Eliminar cuenta:** campos grises que parecen deshabilitados; la lista no menciona pueblo, sapos ni foco; no avisa a un fundador de que pierde el Pro de por vida [23].
17. **DM:** el botón de enviar se ve gris (como deshabilitado) aunque haya texto.
18. **Accesibilidad menor:** la `aria-label` de la pastilla con la hora congelada; la barra lateral de escritorio sin texto visible ni tooltip; el campo de hora del recordatorio del sapo se vio en formato "08:00 AM" (hay que comprobarlo en un móvil real con idioma español).

---

## 6. Qué está bien (conviene conservarlo)

- El foco validado en el servidor: elegir edificio, pastilla global, pausa, abandonar con confirmación en línea y el "+1 min" con enlace al pueblo.
- La confirmación en línea de "Abandonar" y la hoja de bloqueo (explican las consecuencias sin dramatizar).
- El bloqueo es simétrico y completo: feed, DM, búsqueda y buzón.
- El pago entero (checkout → webhook → entitlements → página de confirmación → portal) funciona a la primera y el plan se refleja al momento.
- 0 violaciones axe WCAG A/AA, sin scroll horizontal y con todas las hojas por encima de la barra de navegación.
- El tema noche es correcto en todas las pantallas revisadas.
- El borrado de cuenta tiene doble confirmación y elimina de verdad (el login posterior falla).
