# Plan: "No Dopamine Mode" — BESHY Whisper en blanco y negro

> Sustituye a las fases pendientes de `docs/PLAN_ESTETICA.md` (fases 3–7). Lo ya hecho en
> ese plan (tokens semánticos, tipografía de lectura, limpieza de la landing) se reutiliza:
> gracias a los tokens, cambiar la paleta entera son dos ficheros.
>
> Fecha: 2026-10-09 · Rama: `feature/no-dopamine-mode` (sale de `feature/aesthetic-refresh`)
> · Destino: STG (`staging.whisper.beshy.es`). PROD no se toca.

## 1. La dirección, en una frase

**Un libro electrónico, no una red social.** Blanco y negro, texto muy legible y nada que
compita con lo que escribe el usuario. El toque moderno viene de la tipografía, el espacio
en blanco y un movimiento mínimo y preciso, nunca del color ni de la decoración.

### Principios (en orden de prioridad)

1. **Cero ruido visual (innegociable).** Cada elemento en pantalla tiene que justificar su
   presencia. Si no ayuda a escribir, leer o completar un hábito, se quita o se esconde un
   nivel más abajo.
2. **Monocromo total.** Sin colores de marca, de estado ni de categoría. Las jerarquías se
   construyen solo con peso, tamaño, opacidad del negro y espacio.
3. **Legibilidad de e-reader.** Serif de lectura, 18 px, interlineado 1,6, líneas de
   60–68 caracteres y contraste AA garantizado por test.
4. **Sin incentivos de dopamina.** Nada de contadores públicos, confeti, llamas, badges
   brillantes ni animaciones en bucle. El progreso se cuenta en texto sobrio ("21 días").
5. **Ritual, no feed.** Inspirado en 5 Minute Journal: abrir, escribir en un minuto según
   la franja (mañana / noche) y cerrar.

### Por qué blanco y negro (evidencia, sin exagerar)

- Estudios con el modo escala de grises del móvil (Universidad de Ámsterdam 2024, n=84;
  Wickord & Quaiser-Pohl 2023; Holte, U. North Dakota) muestran entre 20 y 40 min menos de
  pantalla al día, más sensación de control y menos estrés. No cambia cuántas veces se
  desbloquea el móvil.
- Lo de la "dopamina" y la "fatiga ocular" no está medido directamente; es una inferencia.
  Para los ojos importa más el contraste correcto (sin blanco puro sobre negro puro), el
  tamaño de letra y no tener elementos en movimiento. Por eso el plan cuida esas tres cosas
  y no solo quita color.

## 2. Qué aprendemos de 5 Minute Journal

Investigado en la ficha de la App Store (4,8★, 213 valoraciones ES), reseñas y análisis de
terceros:

| Lo que hacen | Lo que dicen los usuarios | Qué hace BESHY |
|---|---|---|
| Rutina guiada de **mañana** (3 gratitudes, 3 cosas que harían el día genial, afirmación) y **noche** (3 cosas buenas, qué mejorar) | "Me lleva un minuto", "simple" | **Encaja 1:1 con nuestras franjas DÍA/NOCHE.** Añadimos un *modo guiado* opcional al crear un whisper (Fase 5) |
| Cita del día | Bien valorada | Ya existe (`DailyQuote`): se rediseña como epígrafe tipográfico, sin tarjeta |
| Retos semanales | — | Ya existen: se presentan en una línea, sin banner |
| "On this day" | Funciona premium | Ya existe (`OnThisDaySection`): estilo cita de libro |
| Timeline + calendario de entradas | — | Backlog: vista calendario de "Mi diario" en el perfil |
| Recordatorio mañana / noche | Clave para el hábito | Comprobar que los recordatorios existentes se alinean con las franjas |
| Bloqueo con código / Face ID | Muy pedido en diarios | Backlog (WebAuthn en PWA) |
| Preguntas personalizadas | Muy valorado | Backlog (candidato a BESHY Pro) |
| **Queja principal:** "la app es más recargada que el diario de papel", "abruma" | — | **Es exactamente nuestro principio 1.** El listón es que la app se sienta tan tranquila como el papel |
| **Queja:** las preguntas se vuelven repetitivas | — | Rotación diaria determinista de prompts y posibilidad de saltar cualquier pregunta |

## 3. Decisiones de diseño (tomadas, no se preguntan)

### 3.1 Paleta

Solo dos colores por tema; todo lo demás es el negro (o blanco) con opacidad.

| Token | Día ("papel") | Noche ("luces apagadas") | Por qué |
|---|---|---|---|
| `canvas` | `#FAFAFA` | `#0A0A0A` | Gris neutro, sin tinte beige. En noche, casi negro (OLED) sin llegar a `#000` para evitar el *smearing* al hacer scroll |
| `ink` | `#141414` | `#E6E6E6` | Sin negro puro ni blanco puro: elimina el halo/deslumbramiento manteniendo 17,7:1 y 15,9:1 |
| `field` | `#FFFFFF` | `#171717` | Superficie de inputs/modales, apenas separada del fondo |
| `ink-hover` | `#000000` | `#FFFFFF` | Estado hover/pressed de botones sólidos |

Escala de opacidades permitida (contraste calculado sobre `canvas`):

| Uso | Clase | Día | Noche |
|---|---|---|---|
| Texto principal | `text-ink` | 17,7:1 | 15,9:1 |
| Texto secundario | `text-ink/70` | 6,7:1 | 7,9:1 |
| Metadatos (mínimo para texto) | `text-ink/60` | 4,7:1 | 6,0:1 |
| Deshabilitado / decorativo (nunca texto que haya que leer) | `text-ink/40` | 2,6:1 | 3,3:1 |
| Separadores (hairline) | `border-ink/10` | — | — |

- **Desaparecen** `accent`, `success`, `success-solid`, `danger` y `danger-solid` como
  colores. Los estados se comunican con icono y texto, algo que además exige WCAG 1.4.1
  (no depender del color):
  - **Error:** icono `CircleAlert` y texto en peso 500.
  - **Éxito:** icono `Check` y texto, sin verde.
  - **Destructivo:** botón con borde (`border-ink`) y confirmación explícita, sin rojo.
- **Hoy hay 70 usos de `text-ink/50` y `text-ink/40` como texto** que no pasan AA con la
  nueva escala. Suben a `/60` o `/70`.
- **Imágenes de interfaz y avatares** en escala de grises (`grayscale`).
  - El contenido que el usuario abre a pantalla completa (su foto al editar el perfil, por
    ejemplo) se muestra en color.
- **Colores de hábito:**
  - Se quita el selector de color de `HabitForm`. Se conserva la columna en BD (sin
    migración) y se ignora al pintar.
  - Los hábitos se distinguen por icono y nombre.
- **Gráficas:** escalas de opacidad de `ink` y patrones (sólido / rayado / contorno) en vez
  de colores.

### 3.2 Tipografía: "ebook moderno"

- **Lectura (contenido de whispers, textarea, citas):** **Literata**, la fuente diseñada para
  Google Play Books, con ejes ópticos para pantalla. Sustituye a Newsreader.
  - Tamaño: 18 px (1,125 rem).
  - Interlineado: 1,6.
  - Ancho máximo: `max-w-[65ch]`.
- **Interfaz (navegación, botones, etiquetas, títulos):** **Geist**, una grotesca neutra y
  actual que da el toque moderno. Sustituye a Montserrat, que es ancha y se ve datada.
  - Títulos en Geist 600 con tracking `-0.02em`.
- **Límites por pantalla:**
  - máximo 2 pesos (400/500 + 600 en títulos);
  - máximo 3 tamaños.
- Números con `tabular-nums`.
- Sin MAYÚSCULAS decorativas.
- Sin cursivas salvo en citas.

### 3.3 Superficies y forma

- **Sin sombras** en tarjetas y botones. Solo una sombra muy suave para hojas
  (modales / bottom sheets), porque necesitan elevarse sobre el contenido.
- **Feed y listas:**
  - pasan de una pila de tarjetas a una lista con separadores hairline, como páginas de un
    libro;
  - las tarjetas se reservan para elementos interactivos agrupados (hábito con check).
- **Radios:**
  - `rounded-lg` (8 px) en controles y `rounded-xl` (12 px) en hojas;
  - se eliminan `rounded-2xl` y `rounded-3xl` (21 usos);
  - los botones pequeños son pastilla.
- **Prohibido:**
  - degradados;
  - glassmorphism decorativo;
  - side-tabs `border-l-4` (9 usos);
  - bordes discontinuos;
  - fondos con orbes o partículas.
- **Toque moderno permitido:**
  - cabecera y barra inferior *sticky* con `bg-canvas/80 backdrop-blur` y hairline inferior;
  - indicador de pestaña activa como una línea de 2 px que se desliza;
  - estados de pulsación por opacidad (`active:opacity-60`);
  - skeletons planos en `ink/5`.

### 3.4 Movimiento

- **Solo funcional:**
  - aparición con fade + 4 px de desplazamiento en 160 ms;
  - cambio de pestaña;
  - check de hábito (trazo del ✓ en 200 ms).
- **Fuera:**
  - todas las animaciones en bucle (`animate-pulse` decorativo ×19, `float`, `pulse-glow`,
    `ping`);
  - `confetti` y `celebration-pop`;
  - el `scale` global en `button:active`;
  - `transition-all`.
- `animate-spin` solo en el indicador de carga de acciones; las cargas de página usan
  skeleton.
- Con `prefers-reduced-motion`, todo pasa a 0 ms.

### 3.5 Anti-dopamina en el producto (decisiones de UI, sin tocar datos)

| Elemento | Hoy | Pasa a |
|---|---|---|
| Contadores de likes/reposts en el feed | Visibles para todos | **Ocultos en whispers ajenos.** El botón sigue funcionando. El autor ve sus números en su perfil. Se controla con una constante `SHOW_PUBLIC_COUNTS` para poder revertirlo |
| Rachas | Número destacado y celebración | Texto sobrio en el perfil ("Racha: 12 días") |
| Insignias 21d/90d y niveles de hábito | Badges con color | Marca tipográfica discreta ("21 días ✓"), sin modal de celebración |
| `ManifestationCelebrationModal` / confeti en `WhisperForm` | Confeti | Confirmación en línea: "Guardado." y vuelta al feed |
| Banners (notificaciones, instalar app, reto activo, offline, cookies) | Pueden coincidir varios | **Un solo hueco de aviso** con prioridad: offline > cookies > el resto. Instalar app solo a partir de la 3.ª visita |
| Puntos rojos y badges de notificación | Color | Punto `ink` de 6 px sin número |
| Emojis en interfaz (10 ficheros) | Sí | Lucide (stroke 1.5) o nada. El contenido del usuario no se toca |
| Iconos decorativos junto a títulos | Abundantes | Fuera. Los iconos solo se usan en acciones y navegación |
| Landing: orbes, partículas, cursor, halo, `LiveStats` | Sí | Fuera. Hero tipográfico: título, una frase y un botón |

## 4. Uso de las skills

Los resultados de la primera pasada fueron discretos porque las skills tienden a "diseñar
más", y aquí el objetivo es quitar. Se usan como **detectores y revisores, no como
generadores**:

- **Se usan:**
  - **impeccable `detect`** (escáner determinista de anti-patrones): al principio como línea
    base y al final como regresión.
  - **impeccable `audit`:** checklist de accesibilidad y contraste antes de entregar.
  - **Emil `review-animations`:** para validar que las pocas animaciones que quedan son
    correctas (curvas, duración, reduced-motion).
  - **ponytail-review:** revisión final del diff para quitar código sobrante.
- **No se usan:**
  - **taste-skill / redesign** y **impeccable `layout`/`polish`/`animate`**: empujan hacia
    estéticas más llamativas, lo contrario de este brief.
  - Siguen vigentes las restricciones de seguridad del plan anterior (§9): sin hooks, sin
    `live`, sin telemetría.

## 5. Fases

Cada fase termina con: tests, lint y build; despliegue a STG; capturas
(375/768/1280 × día/noche) y **aviso al usuario con lo que se puede ver**.

### Fase 0: rama y línea base (≈15 min)
- [ ] Crear la rama `feature/no-dopamine-mode` desde `feature/aesthetic-refresh`.
- [ ] Ejecutar `impeccable detect --json src/app src/components` y guardar el resultado como
      línea base.
- [ ] Hacer el inventario de ruido por pantalla (§3.5): contar banners, iconos, emojis y
      animaciones por ruta, para medir el antes y el después.

### Fase 1: monocromo (el cambio visible grande)
- [ ] `globals.css`: nueva paleta (§3.1) en los dos temas; `--tint-*` del logo a negro y
      blanco.
- [ ] Eliminar los tokens `accent`, `success*` y `danger*` de CSS y Tailwind, y reemplazar
      sus 370 usos:
  - estados → icono + texto;
  - acentos → `ink`.
- [ ] Sombras: borrar `soft` y `lift`; dejar solo `sheet`.
- [ ] Subir `text-ink/50`, `/40` y `/30` usados como texto a `/60` o `/70`.
- [ ] Avatares e imágenes de interfaz en `grayscale`.
- [ ] Colores de hábito ignorados al pintar; quitar el selector de `HabitForm`.
- [ ] Gráficas (`HabitChartsSimple`, `HabitEvolution`, `HabitStats`) en escala de ink.
- [ ] `meta theme-color` por tema (`#FAFAFA` / `#0A0A0A`) y splash/manifest acordes.
- [ ] Test: ampliar `theme-tokens.test.ts` para que **calcule el contraste** de cada paso
      de opacidad permitido y falle si un texto baja de 4,5:1. Además, un test que impida
      reintroducir clases de color de Tailwind (`red-`, `green-`, `amber-`, etc.) y hex con
      croma en `src/components` y `src/app`.

### Fase 2: tipografía ebook
- [ ] `layout.tsx`: Literata (lectura) y Geist (UI) vía `next/font`; retirar Montserrat y
      Newsreader.
- [ ] Escala: `reading` 18/1.6, `title` 24/1.25 (−0.02em), `heading` 18/1.35, `meta`
      13/1.4.
- [ ] Medida de línea `max-w-[65ch]` en el contenido largo.
- [ ] Revisar pesos: sin `font-bold` en interfaz (600 como máximo).

### Fase 3: eliminación de ruido (la fase más importante)

Pasada pantalla a pantalla con la regla "¿ayuda a escribir, leer o completar?":

- [ ] **Cascarón:**
  - cabecera compacta con blur;
  - barra inferior con 4 destinos e indicador de línea;
  - fuera los botones "Mi perfil/Crear" duplicados en móvil.
- [ ] **Feed:**
  - lista con hairlines y contenido en Literata;
  - metadatos en una línea (`alias · hace 2 h · Día`);
  - contadores ocultos (§3.5);
  - el primer whisper visible sin scroll a 375×812.
- [ ] **Crear:**
  - una sola pregunta grande arriba (el prompt de la franja);
  - textarea sin caja, como una página;
  - acciones secundarias (hábitos vinculados, objetivos) plegadas;
  - fuera los bloques de franja con side-tab amarillo/índigo.
- [ ] **Hábitos:**
  - lista limpia con check circular propio y accesible;
  - fuera los bordes discontinuos ("Reto semanal", "Nuevo hábito");
  - controles segmentados unificados;
  - niveles e insignias en texto.
- [ ] **Perfil:**
  - nombre, bio y una línea de datos;
  - pestañas de texto;
  - "On this day" como cita.
- [ ] **Mensajes, iniciativas, búsqueda, invitar, modales:** misma gramática.
- [ ] **Avisos:** componente `NoticeSlot` único (§3.5).
- [ ] **Emojis → Lucide** (incluido 🏆 → `Trophy`). Fuera los iconos decorativos.
- [ ] **Corrección de tildes** en la interfaz ("Hábitos", "Página", "aún", "Sé el primero",
      "días", "Meditación"…).
- [ ] **Landing y precios:** hero tipográfico; fuera `FloatingOrbs`, partículas, cursor y
      `LiveStats`; las secciones pasan a texto con separadores.
- [ ] **Admin:** solo tokens, sin rediseño.

### Fase 4: movimiento mínimo
- [ ] Borrar las animaciones en bucle y de celebración (§3.4) y sus keyframes.
- [ ] Quitar el `scale` global de `button:active` y sustituir `transition-all` por
      propiedades concretas.
- [ ] Usar `hoverOnlyWhenSupported` en Tailwind (en móvil no se quedan hovers pegados).
- [ ] Añadir tres microinteracciones: aparición de lista, indicador de pestaña y check de
      hábito.
- [ ] Toast propio monocromo para confirmaciones ("Guardado."), sin dependencias nuevas.
- [ ] Pasar `review-animations`.

### Fase 5: ritual tipo 5 Minute Journal (funcionalidad pequeña, sin cambios de BD)
- [ ] **Modo guiado** opcional en `WhisperForm`:
  - **DÍA:** "3 cosas por las que estoy agradecido", "Qué haría hoy genial" y "Afirmación".
  - **NOCHE:** "3 cosas buenas de hoy" y "Qué podría haber hecho mejor".
  - Se compone como texto plano en el whisper (sin columnas nuevas).
  - Cualquier campo se puede saltar.
  - Se recuerda la preferencia en `localStorage`.
- [ ] Rotación diaria determinista de `writing-prompts` (mismo prompt todo el día y distinto
      cada día) para combatir la repetición.
- [ ] Cita del día como epígrafe en "Crear" (fuera del feed).
- [ ] Verificar que los recordatorios push existentes cubren mañana y noche (solo
      comprobación; push sigue desactivado en STG).
- [ ] Tests de la composición del texto guiado y de la rotación.
- [ ] **Backlog** documentado, no se implementa: calendario de "Mi diario", bloqueo con
      WebAuthn y preguntas personalizadas.

### Fase 6: calidad y verificación
- [ ] `impeccable detect` comparado con la línea base, más `impeccable audit`.
- [ ] Capturas antes/después en las 11 rutas, 3 viewports y 2 temas, con página de
      comparación.
- [ ] Revisión con lector de pantalla de: check de hábito, toast, `NoticeSlot` y errores de
      formulario.
- [ ] `ponytail-review` del diff.
- [ ] `pnpm test`, `lint` y `build` en verde.
- [ ] Actualizar `DESIGN.md` (nuevo sistema) y `PRODUCT.md` (principio anti-dopamina).

### Fase 7: entrega en STG
- [ ] Despliegue final, health check y resumen con enlaces a las pantallas clave.
- [ ] Merge a `main` y PROD **solo con aprobación explícita**.
- [ ] Al cerrar, preguntar si se borran la cuenta de prueba BSY002 y sus datos.

## 6. Criterios de aceptación

- [ ] 0 colores con croma en la interfaz (verificado por test), excepto el contenido del
      usuario abierto a pantalla completa.
- [ ] Todo el texto ≥ 4,5:1 en ambos temas (verificado por test).
- [ ] 0 animaciones en bucle, 0 confeti y 0 degradados (`impeccable detect` + grep).
- [ ] Como máximo un aviso visible a la vez en cualquier pantalla.
- [ ] Ningún contador de likes/reposts en whispers ajenos.
- [ ] Crear un whisper desde el feed en ≤ 2 toques, con el cursor ya en el texto.
- [ ] El primer whisper del feed visible sin scroll a 375×812.
- [ ] Tests, lint y build en verde; PROD intacto.

## 7. Riesgos

| Riesgo | Mitigación |
|---|---|
| Ocultar contadores reduce el *engagement* medido | Es el objetivo del modo. Es reversible con `SHOW_PUBLIC_COUNTS` |
| Pérdida de identidad de marca al quitar el marrón | La identidad pasa a la tipografía (Literata + Geist) y al logo W en negro. Ver capturas antes de decidir |
| Usuarios que eligieron colores de hábito | El dato se conserva en BD; si se quiere volver al color es un cambio de UI |
| Estados de error menos visibles sin rojo | Icono + texto + `aria-live`, verificado con lector de pantalla |
| Las imágenes OG/PDF/compartir siguen con la paleta antigua | Fuera de alcance; anotado como siguiente paso |

## 8. Fuentes

- App Store, 5 Minute Journal (ES): https://apps.apple.com/es/app/5-minute-journal-motivaci%C3%B3n/id1062945251
- NotePlan, revisión de journals: https://noteplan.co/blog/monthly-planner
- Thingtesting, reseñas Intelligent Change: https://thingtesting.com/brands/intelligent-change/reviews
- Escala de grises y uso del móvil (Mobile Media & Communication, 2024): https://journals.sagepub.com/doi/10.1177/20501579231212062
- Wickord & Quaiser-Pohl (2023), Computers in Human Behavior Reports: https://doaj.org/article/5665cb9f421447b792d3ed7c0377a603

## 9. Estado de ejecución (2026-10-09)

- **Hecho y en STG:** Fases 0–5 (monocromo, tipografía, eliminación de ruido, movimiento mínimo, modo guiado y rotación de preguntas). La ejecución se repartió en 6 agentes en paralelo con ficheros disjuntos; el orquestador integró los cambios, los tests, el build y el despliegue.
- **Verificación:** 135 ficheros de test y 1.658 tests en verde, lint limpio y build OK. `impeccable detect`: 64 hallazgos antes y 0 en ficheros de UI después; los que quedan son de las imágenes de compartir/PDF del servidor (fuera de alcance) y de fixtures de test.
- **Desviaciones:**
  - No hay toast global nuevo: las confirmaciones son en línea con `role="status"`.
  - Se eliminaron los chips de sugerencias: la pregunta del día va como placeholder (una sola pregunta, como 5 Minute Journal).
  - La landing pierde la demo animada y los contadores en vivo.
  - El login con Google pierde el logo a color.
- **Pendiente:** revisión con lector de pantalla, `review-animations` y `ponytail-review` del diff, capturas antes/después en página comparativa, y los backlogs de §2.
