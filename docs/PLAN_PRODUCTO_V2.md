# Plan de producto v2 — Foco que construye, planes que se explican solos

Fecha: 2026-10-19 · Base: `docs/research/INVENTARIO_PRODUCTO.md`, `ESTUDIO_FOCUS_GAMIFICACION.md`, `ESTUDIO_APPS_NATIVAS.md`, `ESTUDIO_PRECIOS.md` · Complementa (no sustituye) `docs/PLAN_SALIDA.md`.

## 1. Diagnóstico en tres líneas

1. **Pro no da hoy nada que el usuario pueda tocar.** Plus y Pro son idénticos salvo "crear iniciativas", y esa pantalla solo existe en `/admin`. Casi todo lo valioso (niveles, partners, timer, estadísticas, On This Day) es igual en los tres planes.
2. **Nadie lidera "foco que construye una ciudad".** Las apps que lo intentan son nicho o caen en free-to-play (diamantes, pases, cajas). Forest pasó a suscripción en dic-2025 con quejas públicas en España. Hay hueco.
3. **Lo más espectacular (bloquear apps, widgets, Apple Watch, timer en pantalla de bloqueo) exige app nativa.** No se puede vender hasta que exista.

## 2. El pilar nuevo: «Pueblo a tinta»

Una sesión de foco (Pomodoro, lectura, estudio, trabajo profundo, creación) **dibuja** un edificio de tu pueblo, en el mismo blanco/gris/negro de la app. No es un juego que compita por tu atención: el pueblo solo crece mientras no estás en el móvil.

**Bucle**
1. Eliges tipo de sesión y duración (25/50/90 min o libre). Biblioteca = lectura, escuela = estudio, taller = trabajo profundo, estudio de artista = creación.
2. Durante la sesión el edificio se va trazando a línea. Si sales, se queda en **andamio** (nunca se destruye nada, a diferencia de Forest).
3. Al terminar: "¿qué has construido?" → una línea que queda como placa del edificio y, si quieres, como whisper. Une foco y diario, que es lo que nadie hace.

**Escalar el pueblo** (lo que el usuario pidió: "tener y escalar tu ciudad")
- Barrios por tipo de foco; cada 10 h de un tipo, el edificio sube de nivel (biblioteca → biblioteca con torre…).
- Hábitos cumplidos plantan elementos pequeños (huerto, fuente, árbol); rachas pausadas no quitan nada.
- Hitos narrativos ("100 horas leyendo: tu biblioteca tiene sala de lectura") en lugar de puntos.

**Social (cooperativo, nunca competitivo)**
- **Foco conjunto** de 2–5 personas: misma hora, cada uno su sesión; si alguien se va, solo se pausa su parte. Construye un edificio compartido entre los pueblos.
- **Iniciativas = obras comunes**: el grupo levanta un puente/plaza con las horas de todos.
- **Visitas** con nota escrita y un camino dibujado entre los pueblos de dos amigos (se alarga con cada foco conjunto).
- Sin ataques, sin rankings, sin robar recursos. Eso separa a BESHY de Clash of Clans/Hay Day sin perder la sensación de construir.

**Reglas anti-dopamina (no negociables, también por ley)**
- Sin moneda virtual comprable ni nada aleatorio (cumple la guía CPC de la UE de 21-3-2025 y el proyecto de ley de menores 121/000052 sobre recompensas aleatorias).
- Tope diario de construcción (p. ej. 4 h): más horas no dan más pueblo.
- Día de descanso elegido; nada se marchita.
- "Modo papel": un interruptor que oculta el pueblo para quien quiera solo el diario.
- Base científica: recompensa informativa (ver lo que has hecho) sí; recompensa tangible esperada no (Deci, Koestner & Ryan 1999).

## 3. Planes: Plus para empezar, Pro "por poco más, todo"

Principio: **escribir, la comunidad, tu racha, el foco y un pueblo básico son gratis siempre.** Se paga profundidad, crear para otros y lo nativo.

| | **Base** 0 € | **Plus** | **Pro** |
|---|---|---|---|
| Whispers día/noche, modo guiado, feed, DMs, racha | ✓ | ✓ | ✓ |
| Hábitos activos | 3 | 10 | Ilimitados (techo técnico 50) |
| Partners de hábito | 1 | 3 | 10 |
| Manifestaciones | 1 | Ilimitadas | Ilimitadas |
| Sesiones de foco | Ilimitadas | Ilimitadas | Ilimitadas |
| Pueblo: barrios / niveles de edificio | 1 barrio, nivel 1 | Todos los barrios, nivel 3 | Todo + niveles máximos y edificios especiales |
| Foco conjunto | Unirte | Unirte y crear (hasta 3 personas) | Crear salas de hasta 5 y recurrentes ("cada martes 19:00") |
| Iniciativas | Unirte a 1 | Unirte ilimitado | **Crear** (hasta 3, 20 miembros) con obra común |
| Estadísticas | 30 días | 12 meses | Histórico completo + informe mensual narrativo |
| Preguntas guiadas | Las del día | Las del día | **Tus propias preguntas** de mañana/noche |
| Exportar | Imagen con marca + **tus datos en JSON/CSV gratis** | Sin marca + PDF | Sin marca + PDF |
| App nativa: widgets, Pomodoro en pantalla de bloqueo / Watch | — | Widgets | **Bloqueo de apps durante el foco**, Watch, Live Activity |

(Exportar tus propios datos pasa a ser gratis: lo exige nuestra propia regla y ayuda en la revisión de tiendas.)

**Precios (IVA incluido)**

| | Mensual | Anual | Anual por mes |
|---|---|---|---|
| Plus | 5,99 € | 39,99 € | 3,33 € |
| Pro | **6,99 €** | **44,99 €** | **3,75 €** |

- Diferencia Plus→Pro: +1 €/mes, +3 € a 6 meses, **+5 € al año** (tope fijado por Carlos). En `/precios` se dice literalmente: "Por 5 € más al año, Pro lo tiene todo". Plus queda como plan ancla y Pro como el evidente.
- El diferencial anterior (+67/+75 %) hacía que Pro no se eligiera. Cuando lleguen bloqueo de apps y Watch, cualquier subida debe respetar el tope de 5 € al año sobre Plus (se sube a la vez o no se sube).
- Prueba: 14 días de **Pro** sin tarjeta (ya implementado). Fundadores: Pro de por vida (25).
- Ojo: las cifras de "60–70 % eligen el plan medio" y el efecto señuelo de Ariely tienen evidencia floja; lo validamos con nuestros eventos (`checkout_started{plan}`), no lo damos por hecho.

## 4. Tiendas y app nativa

| Fase | Qué | Plazo | Coste |
|---|---|---|---|
| **0 (antes de nada)** | Denunciar contenido y bloquear usuarios (obligatorio en App Store 1.2 y en Play) · login con Apple si hay Google (4.8) · borrar cuenta (ya existe) | 4–6 días | 0 |
| **A** | Google Play con la web empaquetada (TWA). Sin pantallas de compra dentro. Prueba cerrada 12+ testers × 14 días | Esta semana + 14 días | 25 $ |
| **B** | App Expo iOS + Android: widgets, Live Activity del Pomodoro (sale también en el Apple Watch desde watchOS 11), push APNs/FCM, compra in-app con RevenueCat escribiendo en `subscriptions` | 8–12 semanas, 1 dev, Mac necesario | 99 $/año Apple + 15 % comisión (Small Business) |
| **B2** | Bloqueo de apps durante el foco: iOS Family Controls (pedir el permiso a Apple **ya**, tarda 1–4+ semanas), Android con permiso de accesibilidad + vídeo para Play | En paralelo a B | 0 |
| **C** | App de Apple Watch completa y tile de Wear OS | 3–5 semanas | 0 |

No hay forma de publicar gratis: Apple solo exime a ONG, centros educativos y organismos públicos. Para la ficha de la UE hace falta una dirección (vale apartado de correos) y un teléfono no personal.

## 5. Hoja de ruta

| Semana | Trabajo | Resultado visible |
|---|---|---|
| 1 | Fase 0 (denuncias/bloqueos), export de datos gratis, plan visible en el perfil + manejo de `upgradeRequired`, aplicar migraciones de `PLAN_SALIDA` §6, pedir Family Controls, cuenta de Play + testers | Lista para tiendas; Pro empieza a "verse" |
| 2 | Nuevos límites por plan (hábitos 3/10/∞, partners, estadísticas 30d/12m/∞) en servidor + `/precios` con los precios nuevos; crear iniciativas desde la app (no solo admin); preguntas guiadas propias (Pro) | Diferencia clara Plus/Pro |
| 2–3 | Timer de foco libre: modelo `focus_sessions` creado en servidor (inicio/fin/tipo/estado), pausa, cuenta atrás, historial; Play (TWA) en prueba cerrada | Foco de verdad |
| 3–5 | Pueblo a tinta v1: estado del pueblo, barrios, andamios, placa "¿qué has construido?", tope diario, modo papel | El pilar nuevo |
| 5–6 | Foco conjunto (Supabase Realtime Presence) + obra común de iniciativas + visitas | Lo social |
| 6–14 | Fase B/B2 nativa: bloqueo de apps y Watch entran en Pro | Lo espectacular |

Modelo de datos nuevo (migraciones aditivas): `focus_sessions`, `town_buildings` (tipo, nivel, placa), `town_ledger` (minutos válidos por día, respeta el tope), `cofocus_rooms` + `cofocus_participants`, `town_paths` (entre dos usuarios). Todo validado en servidor: el cliente no puede declarar minutos.

## 6. Decisiones que tomo por defecto (cambiables)

- Nombre del pilar: "Pueblo" (cercano, calmado) en vez de "ciudad".
- Precios Pro 6,99 € / 32,99 € / 44,99 € (Plus +1 € / +3 € / +5 €).
- Plus pasa de "hábitos ilimitados" a 10: a quien ya pague Plus se le mantiene ilimitado (grandfathering).
- Primero Android (más rápido y barato), después iOS.

## 7. Riesgos

| Riesgo | Mitigación |
|---|---|
| El pueblo contradice "sin dopamina" | Reglas de §2, modo papel, sin moneda ni azar ni rankings; medir uso nocturno y sesiones abandonadas |
| Rechazo en App Store (contenido de usuarios, pagos fuera) | Fase 0 antes de enviar; compra in-app en iOS |
| Family Controls tarda o se deniega | No se anuncia en `/precios` hasta tenerlo; Pro se sostiene con crear/estadísticas/preguntas |
| Moderación del social (Habitica cerró sus gremios en 2023 por coste) | Grupos pequeños (≤20), privados por invitación, denunciar/bloquear, sin foros públicos |
| Un solo desarrollador | Hoja de ruta por valor visible; lo nativo empieza tras validar el pueblo en web |

## 8. Decisiones del 2026-10-20

- **Primero la PWA**, después las tiendas. Los testers de Play (12+ durante 14 días) salen cuando la PWA esté activa:
  1. Instagram: publicación pidiendo testers.
  2. Correo a los primeros registrados y a los más activos.
  3. Correo a quienes pagaron primero, aunque hoy no tengan suscripción.
- **Sapos** (Brian Tracy, *Eat That Frog* + regla de 2 minutos de James Clear), pilar nuevo:
  - **Mecánica:** cada día nombras la tarea que más evitas, la trocéas empezando por un primer paso de 2 minutos y la ramificas según el bloqueo ("no sé por dónde empezar", "es enorme", "me da miedo hacerlo mal", "es aburrido", "depende de otra persona").
  - **Base:** 1 sapo al día y el primer paso de 2 minutos. Así el núcleo es gratis y engancha sin dopamina.
  - **Plus:** ramificación en árbol, plantillas por bloqueo, recordatorio matinal e historial.
  - **Pro:** sapo compartido con un partner (solo se ve el estado) y revisión semanal.
  - **Valoración:** podría ser una app propia. Primero se valida dentro de BESHY y, si funciona, se separa reutilizando el mismo backend.
- **Sprint en curso:**
  - denunciar y bloquear;
  - límites de plan 3/10/∞, partners 1/3/10 y estadísticas 30 días/12 meses/histórico;
  - plan visible en el perfil y exportación de datos gratis;
  - precios Pro 6,99 € / 32,99 € / 44,99 €;
  - Pro crea iniciativas desde la app;
  - sesiones de foco reales;
  - sapos;
  - preguntas guiadas propias (Pro).

## 9. Aprobación (2026-10-20)

- Plan v2 aprobado en general.
- **Pueblo:** sigue adelante con sensación de construir tipo Hay Day / Clash of Clans, siempre dentro de las reglas anti-dopamina de §2 (sin moneda comprable, sin azar, sin ataques ni rankings).
- **Regla de precios** (se mantiene en futuros cambios):
  - gran diferencia de valor entre Base y Pro;
  - precio bajo en general;
  - **muy poca diferencia de precio entre Plus y Pro**: como mucho 5 € al año (hoy +1 €/mes, +3 €/6 meses, +5 €/año). Corregido el 2026-10-20 a petición de Carlos (antes +10 €/año).

## 10. Ideas apuntadas (feedback de Carlos, 2026-10-21)

- **Momento a color.** Cuando un barrio o el pueblo entero llega a su último nivel, el pueblo se ve una vez a color: una recompensa por lo construido, nunca una lotería. Encaja con "dopamina ganada": ocurre poco, se anuncia y no se puede comprar. Candidato a Pro, o a todos al completar el pueblo. A largo plazo.
- **Elegir qué construyes (hecho, 2026-10-21):** al empezar el foco se elige el edificio ("¿Qué quieres construir?") con su nivel y lo que le falta. Desde el pueblo, "Construir aquí" abre el foco con ese edificio. Más adelante: elegir dentro del edificio qué pieza crece (ala, torre, jardín).
