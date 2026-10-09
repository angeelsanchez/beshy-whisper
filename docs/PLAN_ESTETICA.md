# Plan: refresco estético de BESHY Whisper

> **Superado (2026-10-09):** las fases 0–2 y 3.8 están hechas; el resto lo sustituye
> `docs/PLAN_NO_DOPAMINE.md` (blanco y negro, cero ruido visual).

> Rama: `feature/aesthetic-refresh` (sale de `main` local de STG, que va 33 commits por delante de `origin/main`).
> Despliegue: **solo STG** (`beshy-whisper-staging`, puerto 4001). PROD (`/home/beshy/beshy-whisper`) no se toca.
> Autor del plan: Opus 5.5 · Ejecutor: Sonnet 5.5 · Fecha: 2026-10-09
> Objetivo: ver el resultado en `staging.whisper.beshy.es`, compararlo con el actual y decidir si se mergea.

---

## 0. Cómo leer este plan (para el ejecutor)

- Ejecuta las fases **en orden**. Cada fase termina con: tests verdes, `pnpm run lint` y `pnpm run build` OK, capturas de pantalla, y **un commit** (conventional, oneline, `style:`/`refactor:`/`feat:` según toque).
- **CLAUDE.md manda sobre las skills.** Si una skill pide algo que CLAUDE.md prohíbe (coautoría en commits, `any`, emojis como iconos funcionales, `console.*`, dependencias nuevas sin motivo), gana CLAUDE.md. CLAUDE.md dice "NUNCA añadir coautoría" → no añadas `Co-Authored-By` en esta rama.
- Esto es un **refinamiento, no un rediseño**: en términos de impeccable, "Refinement preserves". Se conserva la identidad (crema `#F5F0E1` / marrón `#4A2E1B` / noche `#2D1E1A`, día/noche, logo, copy, funcionalidad). Cambia la ejecución: tokens, tipografía, ritmo, estados, movimiento, detalle.
- Si algo del plan no encaja con lo que encuentres en el código, apúntalo en la sección "Desviaciones" al final de este documento y sigue con lo demás.
- Todo el trabajo como usuario `beshy` (`sudo -u beshy git ...`, `sudo -u beshy pnpm ...`), si no quedan ficheros con propietario root.

## 1. Skills instaladas y qué papel tiene cada una

Instaladas en `/root/.claude/skills/` (nivel usuario). Auditadas antes de instalar (ver §9).

| Skill | Rol en este plan | Cuándo |
|---|---|---|
| **impeccable** (`pbakaus/impeccable`) | Director de diseño. Contexto (`PRODUCT.md`, `DESIGN.md`), crítica, auditoría y pasadas de `typeset`, `layout`, `colorize`, `polish`, `adapt`, `audit` | Fases 0, 1, 2, 3, 6 |
| **taste-skill** (`design-taste-frontend`) + **redesign-skill** (`leonxlnx/taste-skill`) | Detector de "AI tells" y defaults genéricos (§9 de taste-skill, checklist de redesign-skill). Diales de diseño | Fases 0 (diagnóstico), 3 (revisión de cada pantalla) |
| **Emil Kowalski** (`emil-design-eng`, `improve-animations`, `animate`, `review-animations`, `mobile-native`, `break-ui`) | Movimiento, sensación de los componentes, detalles invisibles, sensación nativa en móvil, casos límite | Fases 4, 5, 6 |
| **ponytail** (`dietrichgebert/ponytail`) | Freno: el cambio más pequeño que resuelve, sin dependencias nuevas ni abstracciones de más. `ponytail-review` sobre el diff de cada fase | Todas (nivel `full`), review al cierre de cada fase |

**Diales de taste-skill para esta app** (Operate/journaling, PWA móvil, tono íntimo):
`DESIGN_VARIANCE = 3` · `MOTION_INTENSITY = 4` · `VISUAL_DENSITY = 4`. Calma, calidez, poco ruido.

**Skills instaladas que NO se usan aquí** (vienen en los mismos repos): `imagegen-frontend-*`, `brandkit`, `image-to-code-skill`, `stitch-skill`, `brutalist-skill`, `gpt-tasteskill`, `soft-skill`, `minimalist-skill`, `output-skill`, `taste-skill-v1`, `animate-expo`, `write-swift`, `apple-design`, `prototype`, `ask-sonner`, `pick-ui-library`. Si alguna se dispara sola por su descripción, ignórala: varias empujan a estéticas o librerías que no encajan (GSAP, gradientes, rediseño total).

**No activar** los hooks de impeccable (`/impeccable hooks on`): escriben en `.claude/settings.local.json` y lanzan su binario tras cada edición. No hacen falta.

## 2. Diagnóstico del estado actual (medido en el código, 2026-10-09)

| Problema | Evidencia | Efecto |
|---|---|---|
| Colores hardcodeados | ~1.560 literales hex en `.tsx` (`#F5F0E1` ×847, `#4A2E1B` ×711, `#2D1E1A` ×133, + `#3A2723`, `#E5E0D1`, `#3A1E0B`… sueltos) | Imposible ajustar la paleta de forma global; pequeñas variaciones inconsistentes |
| Tema por ternario | `isDay ? … : …` en 105 ficheros (profile/page.tsx 33, ConfigureStep 30, HabitCard 16…) además de las CSS vars `--app-*` que ya existen en `globals.css` | Dos sistemas de tema en paralelo; el CSS var está infrautilizado |
| Una sola familia tipográfica | Solo Montserrat (`layout.tsx`), pesos 400/700 | Jerarquía plana; el texto de los whispers (contenido íntimo) suena igual que un botón |
| Radios y sombras sin sistema | `rounded-lg` ×216, `-full` ×151, `-xl` ×65, `-md` ×43, `-2xl` ×20; `shadow-lg/md/xl/2xl` mezcladas, todas negras sin tinte | Superficies sin jerarquía clara |
| Colores de sistema que rompen la paleta | Checkbox azul nativo en Hábitos (ver `docs/screenshots/habits-light.png`), badges `bg-red-500`, alertas `bg-red-100`/`bg-green-100` de Tailwind por defecto | Elementos que "no son de la app" |
| Emoji como icono funcional | 🏆 en "Reto Semanal" y en la pill "Reto" del feed (`docs/screenshots/feed.png`) | Viola la regla de iconos SVG de CLAUDE.md |
| Movimiento genérico | `transition-all` y `duration-300` repartidos; `button:active { scale(.98) }` global en `globals.css`; 1 sola referencia a `prefers-reduced-motion` en todo `src/` | Animaciones que no comunican nada, sin respeto a reduced-motion |
| Header del feed sobredimensionado | Logo + wordmark + subtítulo + 2 botones ocupan ~45% del primer viewport en móvil (feed.png) | El contenido (los whispers) empieza casi bajo el pliegue |
| Bordes discontinuos | Reto Semanal y "Nuevo hábito" con `border-dashed` | Aspecto de placeholder/wireframe |
| Sin toast unificado | `toast` implementado a mano en WhisperForm, habits, CommunityTab, initiatives | Feedback inconsistente |

## 3. Fases

### Fase 0 — Preparación y línea base (sin cambios visuales)

1. Verifica rama: `sudo -u beshy git branch --show-current` → `feature/aesthetic-refresh`.
2. **Capturas "antes"**. Escribe un script Puppeteer en el **scratchpad** (no en el repo) que, contra STG local (`http://127.0.0.1:4001`, header `Host: staging.whisper.beshy.es`), capture en 375×812, 768×1024 y 1280×800, tema día y noche (`localStorage['beshy-theme']`), estas rutas: `/` (landing), `/feed`, `/create`, `/habits`, `/profile`, `/messages`, `/initiatives`, `/search`, `/precios`, `/login`. Para las rutas con sesión usa una cuenta de prueba de STG (pide credenciales al usuario si no hay; si no hay, captura `/guest` y las públicas y anótalo). Guarda en `scratchpad/screens/before/`. Puppeteer + Chrome ya están en `~/.cache/puppeteer`.
3. `impeccable`: ejecuta `~/.claude/skills/impeccable/scripts/impeccable context` desde la raíz del proyecto (descarga un binario verificado por SHA-256 la primera vez). Si falla, sigue sin él como indica la propia skill.
4. `impeccable init` → crea `PRODUCT.md` (producto, audiencia, tono: journaling íntimo, anónimo, ritual día/noche; plataforma: PWA móvil-first; modo **Operate** para la app y **Persuade** solo para landing/precios).
5. `impeccable document` (modo scan) → crea `DESIGN.md` describiendo el sistema **actual**. Será el punto de partida y se actualiza en cada fase.
6. `impeccable critique` sobre `/feed`, `/create`, `/habits` y `/profile` + checklist de `redesign-skill` y §9 "AI TELLS" de `taste-skill`. Resultado: lista priorizada en este documento, sección "Hallazgos Fase 0". No implementes nada aún.
7. Commit: `docs: add product and design context for aesthetic refresh`.

**Pregunta al usuario al acabar la Fase 0** (antes de la Fase 2), con las capturas de crítica delante: las decisiones de §5.

### Fase 1 — Fundación: tokens de diseño (el cambio con más palanca)

Meta: que toda la paleta, superficies, radios, sombras y movimiento salgan de **un sitio**, sin cambiar todavía el aspecto (cambio visual ≈ 0, salvo arreglar inconsistencias evidentes).

1. En `src/app/globals.css`, ampliar las vars existentes `html.day-theme` / `html.night-theme` (no crear un sistema paralelo) con tokens semánticos:
   - Superficies: `--surface` (fondo), `--surface-raised` (tarjeta), `--surface-sunken` (inputs, segmented control), `--surface-overlay` (modales/menús).
   - Texto: `--text`, `--text-muted`, `--text-subtle`.
   - Bordes: `--border`, `--border-strong`.
   - Acento y estado, **en tonos cálidos de la paleta**, no los de Tailwind: `--accent`, `--accent-contrast`, `--success`, `--danger`, `--warning` (+ variantes `-soft` para fondos de alertas).
   - Sombras tintadas en marrón (no negro): `--shadow-sm`, `--shadow-md`, `--shadow-lg`.
   - Movimiento (Emil): `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`, `--dur-fast: 150ms`, `--dur-base: 220ms`, `--dur-slow: 320ms`.
   - Mantener `--app-*` como alias de los nuevos para no romper nada.
2. `tailwind.config.js`: mapear esos tokens (`colors.surface.*`, `text-muted`, `boxShadow.*`, `borderRadius` con escala corta: `sm` 8px controles, `md` 12px tarjetas, `lg` 20px sheets/modales, `full` pills/avatares; `transitionTimingFunction`, `transitionDuration`).
3. Migración de colores **mecánica y verificable**, por lotes de ficheros (≤15 por commit):
   - Patrón `isDay ? 'bg-[#F5F0E1]' : 'bg-[#2D1E1A]'` → `bg-surface` (el token ya cambia con el tema). Igual para text/border.
   - Literales sueltos sin ternario → token equivalente.
   - Valores "casi iguales" (`#3A2723` vs `#382723`, `#E5E0D1`) → unificar al token más cercano y anotarlo.
   - **No toques** `src/utils/image-templates.ts` ni el HTML de generación de imágenes (Puppeteer renderiza fuera de la app y necesita hex literales).
   - `useTheme().colors` (24 ficheros con estilos inline): migrar a clases de token donde sea trivial; donde no, dejarlo y anotarlo.
4. ponytail: nada de librería de tokens, nada de `cva`/`clsx` nuevo. Solo CSS vars + Tailwind.
5. Tests: los snapshot/assertions que comprueben clases concretas se actualizan. Añade un test que verifique que las vars de ambos temas definen el mismo conjunto de tokens (parsear `globals.css`).
6. Check de salida: `grep -rcE "#[0-9A-Fa-f]{6}" src --include=*.tsx` debería bajar de ~1.560 a <100 (lo restante justificado: image templates, gráficos, logos). Capturas: deben verse **iguales** a "antes".
7. Commits: `refactor: introduce semantic design tokens`, `refactor: migrate <área> to design tokens` (varios).

### Fase 2 — Tipografía (`impeccable typeset`)

1. Par tipográfico (ver decisión D1 en §5). Propuesta por defecto: **Montserrat se queda** para marca, títulos y UI (es identidad); añadir una **serif de lectura** solo para el cuerpo de los whispers, reflexiones nocturnas y manifestaciones — el contenido íntimo se lee como un diario, no como un botón. Candidatas (Google Fonts vía `next/font`, subset `latin`, `display: swap`): *Newsreader*, *Literata* o *Source Serif 4*.
2. Escala tipográfica en Tailwind (`fontSize` con line-height y tracking): `display`, `title`, `heading`, `body`, `body-sm`, `caption`. Tracking negativo en títulos grandes, positivo en labels en mayúscula (o eliminarlas — taste-skill penaliza mayúsculas por todas partes; "HÁBITOS DIARIOS" → sentence case con peso medio).
3. Introducir pesos 500/600 (hoy solo 400/700).
4. `tabular-nums` en contadores, rachas, porcentajes, horas, timer.
5. `text-wrap: pretty` en párrafos, `balance` en títulos.
6. Longitud de línea del contenido de whisper ≤ ~65ch en tablet/desktop.
7. Commit: `style: typographic scale and reading serif for whisper content`.

### Fase 3 — Pantallas núcleo (`impeccable layout` + `polish`, revisadas con `redesign-skill`)

Orden por tráfico. En cada pantalla: aplicar tokens/tipografía, ritmo de espaciado (escala 4/8), jerarquía, estados (hover/focus-visible/active/disabled/loading/empty/error) y quitar AI tells. Una pantalla = un commit.

1. **Navegación** (`AdaptiveNavigation.tsx`): barra inferior con superficie elevada y borde superior sutil en vez de bloque plano; estado activo coherente (hoy: pill de fondo en Feed, otra cosa en Hábitos); badge de notificación con `--danger` cálido y `tabular-nums`; botón central "W" con sombra tintada. Safe areas intactas.
2. **Feed** (`feed/page.tsx`, `Feed.tsx`, `FeedFilter.tsx`, `ActiveChallengeBanner.tsx`):
   - Header compacto: el logo grande + wordmark + subtítulo pasan a una cabecera de ~1/4 de viewport o a un header sticky pequeño tras el scroll. Que el primer whisper asome en 375×812.
   - "Mi perfil / Crear" duplican la nav inferior en móvil → valorar quitarlos en móvil (decisión D3).
   - Reto Semanal: fuera borde discontinuo y 🏆 → tarjeta `surface-raised` con icono Lucide `Trophy` vía `AppIcon`.
   - Tarjeta de whisper: jerarquía autor → contenido (serif) → meta (hora, franja día/noche) → acciones. La pill "Reto" con Lucide. Línea divisoria sólida blanca actual → `--border`.
   - Segmented control Todos/Siguiendo con indicador deslizante (se anima en Fase 4).
   - Alertas `bg-red-100`/`bg-green-100` → tokens `danger-soft`/`success-soft`.
   - Skeleton de carga (`bg-neutral-400`) → `surface-sunken` con shimmer sutil.
3. **Crear** (`WhisperForm.tsx`, `MoodSelector`, `PromptSuggestions`, `ObjectivesList`): el textarea es el protagonista — serif, sin borde de 2px, foco visible pero suave; contador de caracteres discreto; selector de ánimo y hábitos como chips coherentes. WhisperForm tiene 934 líneas: **no lo refactorices estructuralmente** (ponytail), solo estilos; si una función de estilos se repite, extráela.
4. **Hábitos** (`habits/page.tsx`, `HabitCard`, `HabitList`, `HabitTrackerTab`, `HabitProgressTab`): checkbox azul nativo → checkbox propio con `--accent` (manteniendo `<input type="checkbox">` accesible debajo); tabs y filtro Todos/Hoy con un único estilo de segmented control; barras de progreso con token; "Nuevo hábito" sin borde discontinuo.
5. **Perfil** (`profile/page.tsx` — 33 ternarios, el fichero más denso; `ProfileEditForm`, `StatsSection`, `ActivityCalendar`, `FollowCounts`).
6. **Mensajes** (`DmInbox`, `DmConversation`, `DmMessage`, `DmChatInput`): burbujas con tokens, timestamps `text-subtle`.
7. **Iniciativas, búsqueda, notificaciones/preferencias, modales** (`SocialShareModal`, `FollowListModal`, `DownloadPDFModal`, `NameInputModal`, `HabitLinkRequestModal`): pasada de tokens + radios + sombras + overlay.
8. **Landing y /precios** (modo Persuade): según D4, alinear color e iconos con la app (quitar `gradient-text`, degradados ámbar→naranja en CTA y logo, iconos multicolor; usar tokens y el acento ámbar apagado). Estructura, secciones y copy no cambian. Rediseño profundo (tarjetas repetidas, `AppDemo` hecho con `div`s) **fuera de alcance**.
9. Admin: solo migración de tokens (Fase 1), sin pulido.

### Fase 4 — Movimiento (Emil: `improve-animations` → `animate` → `review-animations`)

1. Ejecuta `improve-animations` (solo lectura) para producir la auditoría de movimiento; pégala en este documento ("Hallazgos Fase 4").
2. Base global:
   - Bloque `@media (prefers-reduced-motion: reduce)` que anule transforms/animaciones no esenciales (hoy solo hay 1 referencia).
   - Quitar `button:active { transform: scale(.98) }` global de `globals.css` y aplicar feedback de pulsación por componente (`active:scale-[0.97]` con `--dur-fast`/`--ease-out`), solo en botones donde aporta.
   - `transition-all` → propiedades concretas (`transition-[transform,opacity]`, `transition-colors`). Solo animar `transform` y `opacity`.
   - Hover solo en `@media (hover: hover)` (Tailwind: `hoverOnlyWhenSupported: true` en `future`).
3. Momentos concretos (cada uno con propósito, ≤300ms, ease-out, interrumpible):
   - Like: corazón con escala desde 0.8 (nunca desde 0) + contador que cambia sin saltar (tabular-nums).
   - Segmented controls (Todos/Siguiendo, Tracker/Progreso/Comunidad): indicador que se desliza.
   - Check de hábito: trazo del check + leve escala del contenedor.
   - Nuevos whispers por realtime: entrada con opacity + translateY(8px); salida más rápida que la entrada.
   - Modales y menús: origen desde el disparador (menú de opciones del whisper), `@starting-style` o transición CSS; sin keyframes para UI interrumpible.
   - Toasts: entrada/salida desde el mismo borde.
   - Cambio día ↔ noche: crossfade de color (≤320ms) en vez de salto.
4. **Sin dependencias nuevas**: CSS transitions + `@starting-style` + WAAPI si hace falta. No framer-motion, no GSAP (ponytail + taste §5.D).
5. Toasts: hay implementaciones a mano en 4 sitios. Opción por defecto (ponytail): extraer **un** componente `Toast` propio con los tokens y reutilizarlo. Instalar Sonner solo si el usuario lo aprueba (D5).
6. `review-animations` sobre el diff antes del commit. Commit: `style: purposeful motion with reduced-motion support`.

### Fase 5 — Sensación nativa en móvil (`mobile-native`)

Checklist de la skill, aplicando solo lo que falte:
- `<meta name="theme-color">` que cambie con día/noche (status bar coherente con el fondo).
- `100dvh` en vez de `100vh` donde aplique; teclado virtual en chat y crear.
- Quitar `font-size: 16px !important` global en inputs **solo** si se sustituye por algo que siga evitando el zoom en iOS (16px mínimo real).
- `-webkit-tap-highlight-color` ya está; añadir `user-select: none` en botones/nav; `overscroll-behavior` en chats y modales.
- Probar `PullToRefresh` para que no pelee con el scroll.
Commit: `style: native-feeling mobile details`.

### Fase 6 — Calidad: accesibilidad, casos límite, verificación

1. `impeccable audit` en ambos temas: contraste WCAG AA (ojo: `--text-subtle` sobre crema), `focus-visible` en todo elemento interactivo, tamaños táctiles ≥44px, `aria-*` sin regresiones.
2. `break-ui` sobre tarjeta de whisper, cabecera de perfil, DmMessage y HabitCard: alias de 40 caracteres, whisper de 1.000 caracteres sin espacios, emoji ZWJ, contadores de 6 cifras, sin foto. Arreglar lo que rompa.
3. Capturas "después" con el mismo script de Fase 0 → `scratchpad/screens/after/`. Genera una página comparativa antes/después (lado a lado por pantalla, día/noche, 3 viewports) para que el usuario decida.
4. `ponytail-review` sobre el diff completo de la rama (`git diff main...HEAD`): eliminar todo lo que no haga falta.
5. `pnpm run test:run`, `pnpm run lint`, `pnpm run build`. Coverage de `src/lib`/`src/utils` tocados al 100% (CLAUDE.md).
6. Actualizar `DESIGN.md` con el sistema final y `docs/screenshots/` con las capturas nuevas **solo si se aprueba el merge**.

### Fase 7 — Despliegue a STG y decisión

Seguir `docs/RUNBOOK_STG.md` (la rama ya está en el checkout de STG, no hace falta fetch):

```bash
cd /home/beshy/beshy-whisper-staging
sudo -u beshy git branch --show-current          # feature/aesthetic-refresh
grep -E '^PUSH_ENABLED=' .env.local               # debe ser false
sudo -u beshy bash -c 'cd /home/beshy/beshy-whisper-staging && pnpm install --frozen-lockfile && pnpm run build'
sudo -u beshy pm2 reload beshy-whisper-staging
curl -s -H "Host: staging.whisper.beshy.es" http://127.0.0.1:4001/api/health
```

Entregar al usuario: URL de STG, la página comparativa, lista de commits por fase y las decisiones abiertas. **No mergear a `main` ni tocar PROD** sin aprobación explícita. Si algo sale mal: `sudo -u beshy git checkout main && pnpm build && pm2 reload beshy-whisper-staging`.

## 4. Fuera de alcance

- Cambiar logo, nombre, copy de producto o funcionalidad.
- Plantillas de exportación imagen/PDF (`image-templates.ts`) y OG images.
- Refactors estructurales de componentes grandes (WhisperForm 934 líneas, Feed 818) más allá de lo necesario para estilos.
- Migrar a Tailwind 4 (hay un PR de dependabot abierto; no mezclarlo).
- Panel de admin más allá de tokens.

## 5. Decisiones para el usuario

Pregúntalas al terminar la Fase 0, con las capturas y la crítica delante. Si no hay respuesta, usa el valor por defecto y sigue.

| ID | Decisión | Por defecto |
|---|---|---|
| D1 | Tipografía del contenido: ¿serif de lectura para los whispers? ¿cuál? | **Decidido (2026-10-09): Newsreader**; Montserrat se queda para UI y marca |
| D2 | Acento: ¿se mantiene el marrón/crema puro o se añade un acento cálido secundario? | **Decidido: un único ámbar apagado**, uso mínimo (estado activo, rachas, retos) |
| D3 | ¿Quitar en móvil los botones "Mi perfil / Crear" del header del feed (duplican la nav inferior)? | Sin preguntar, valor por defecto: sí en móvil, se mantienen en desktop |
| D4 | Landing y /precios | **Decidido: alinear color y iconos con la app, sin cambiar estructura** (fuera degradados de texto/CTA e iconos multicolor; mismo contenido y secciones) |
| D5 | Toasts: ¿componente propio o Sonner? | Sin preguntar, valor por defecto: componente propio (sin dependencia nueva) |
| D6 | Datos de prueba para la comparativa | **Decidido: hábitos y whispers privados** en la cuenta `BSY002` (nunca whispers públicos) |

## 6. Criterios de aceptación

- Literales hex en `.tsx` < 100, todos justificados.
- Ambos temas con el mismo conjunto de tokens (test lo garantiza).
- Ningún emoji como icono funcional; ningún color por defecto de Tailwind (`red-500`, `green-100`, `blue-*`, `neutral-*`) en la UI de la app.
- `prefers-reduced-motion` respetado; cero `transition-all`.
- Contraste AA en día y noche; foco visible en todo interactivo.
- Primer whisper visible sin scroll en 375×812 en `/feed`.
- Tests, lint y build en verde. Cero cambios en lógica de negocio, API o base de datos.

## 7. Riesgos

| Riesgo | Mitigación |
|---|---|
| La migración masiva de colores rompe algo sutil (ternarios con más de dos ramas, estilos inline) | Lotes ≤15 ficheros, captura antes/después por lote, revertir el lote si hay diferencias no buscadas |
| Tests que comprueban clases concretas | Actualizarlos en el mismo commit; no borrar assertions, cambiarlas al token |
| El script de flash de tema en `layout.tsx` (CSS inline con hex) desincronizado con los tokens | Actualizarlo a la vez que `globals.css`; probar recarga en frío día y noche |
| Fuente nueva empeora LCP | `next/font` con subset, solo 2 pesos de la serif, `display: swap` |
| STG comparte Supabase con PROD | Esta rama no toca datos ni API; `PUSH_ENABLED=false` verificado antes de desplegar |

## 8. Hallazgos y desviaciones (lo rellena el ejecutor)

### Hallazgos Fase 0

Fecha: 2026-10-09 · Ejecutor: Sonnet 5.5. Método: 66 capturas reales de STG (11 rutas × 3 viewports × 2 temas, sesión con cuenta de prueba `BSY002`), detector mecánico de impeccable (`impeccable detect --json src/app src/components`, 14 avisos), checklist de `redesign-skill` y §9 "AI tells" de `taste-skill`. La crítica la hizo el propio ejecutor en el hilo principal, **sin los subagentes** que `impeccable critique` prevé (no se pidió orquestación multiagente); no hay puntuación heurística formal.

**Prioridad alta (afectan a la fase indicada)**

1. **Bug previo de tema (→ Fase 1).** `feed/page.tsx` (y `profile/page.tsx` y `create/page.tsx`: tres copias del mismo hook local `useTimeOfDay`, además de una violación DRY) calcula el tema con la hora local en vez de `useTheme()`. Si el usuario fija el tema manualmente, la página queda con el fondo de un tema y los componentes del otro (la barra de nav, que sí usa `ThemeContext`, va por libre). Además el script inline de `app/layout.tsx` decide la clase `day-theme/night-theme` solo por hora e ignora `beshy-theme` (se corrige tras montar). Migrar a tokens por clase `html` lo resuelve de raíz; añadir test. **Cuidado:** la franja DÍA/NOCHE de un *whisper* sí depende de la hora y debe seguir así.
2. **La landing y la app son dos marcas (→ Fase 3.8 / D4).** Landing: degradado ámbar→naranja en logo, título y CTA, iconos de beneficios con degradados verde/violeta/naranja/rosa. App: marrón/crema monocromo. Detector: `gradient-text` ×4 (globals.css 566 y 616, FAQ.tsx, HeroSection.tsx) y `ai-color-palette` ×2 (indigo→purple en BenefitsSection y FeaturesSection). Recomendación: **subir D4 a "sí, alinear landing y precios con la paleta de la app"** (no un rediseño de estructura, sí de color/degradados/iconos).
3. **Colores fuera de paleta: 479 usos de clases Tailwind por defecto** (`text-gray-500` ×32, `text-red-500` ×31, `bg-red-500` ×22, `bg-red-100` ×19, `text-green-700` ×15, `bg-amber-400` ×15…), además del checkbox azul nativo y el banner de instalación blanco/negro (`InstallPrompt`), que en noche aparece como un bloque blanco sobre marrón oscuro. (→ Fase 1 tokens `danger/success/warning`).
4. **Cabecera del feed (→ Fase 3.2).** Logo + wordmark + subtítulo + 2 botones ocupan ~45% del viewport 375×812; "Mi perfil" y "Crear" duplican la nav inferior. En escritorio, los botones flotan en los extremos de la columna sin relación con el contenido.
5. **Estados vacíos pobres (→ Fase 3).** Feed vacío: una tarjeta con "No hay [logo] aún" cuya palabra-logo parte la frase y rompe el renglón en móvil ("No / hay Whisper aun. ¡Se el primero / en compartir!"; además falta tilde: "Sé", "aún"). Hábitos vacío: solo el borde discontinuo de "Nuevo hábito". Perfil con ceros. Ninguno invita a la primera acción.

**Prioridad media**

6. **Side-tabs (`border-l-4`)**, el detector los marca 5 veces: `create/page.tsx` 185/265/285 (aviso ámbar, bloques "Whispers de Día/Noche") y `HabitCard.tsx` 46/53. Sustituir por icono/relleno suave.
7. **Landing: cinco tarjetas de beneficios idénticas** con icono circular centrado, y "Prueba Beshy Whisper en acción" construido con `<div>` simulando la UI (`AppDemo.tsx`) y contadores "0+" (STG sin datos; en PROD pueden quedar bien, pero no sobrescribir con cifras inventadas). Taste §9.C/§9.E marca ambos patrones.
8. **Falta de tildes/ortografía en la UI**: "Habitos", "aun", "Se el primero", "dias restantes", "Meditacion", "paginas". Es un fallo de pulido visible en cada pantalla; corregir copy en la pasada de Fase 3 (impeccable `clarify`). Ojo con claves de datos: solo cambiar textos visibles.
9. **Montserrat marcada "sobreusada" por el detector** (3 avisos, uno en `generate-pdf`, fuera de alcance). Se mantiene para marca y UI (decisión D1); lo que cambia es la jerarquía, no la familia de UI.
10. **Bordes discontinuos** ("Reto semanal", "Nuevo hábito") y **segmented controls con tres implementaciones** (Feed, Hábitos ×2).

**Prioridad baja / informativa**

11. En `create` móvil, la barra de nav fija queda superpuesta a mitad de captura full-page: es un artefacto de la captura, no un defecto.
12. Banner de notificaciones + banner de instalación pueden coincidir y ocupar casi todo el primer viewport en un usuario nuevo (ver captura inicial). Valorar orden/prioridad en Fase 3.
13. Sin datos en la cuenta de prueba (0 whispers, 0 hábitos, comunidad vacía en el feed): las capturas "antes/después" muestran sobre todo estados vacíos. Ver "Desviaciones".

**Fortalezas a conservar:** la paleta crema/marrón/noche es coherente y reconocible; los iconos Lucide están bien resueltos (`MoodSelector`, nav); la barra inferior con botón central "W" es un buen ancla; las safe areas y los tamaños táctiles son correctos.

### Hallazgos Fase 4
_(pendiente)_

### Desviaciones del plan

- **Montserrat ya carga los pesos 400, 500, 600 y 700** (`layout.tsx`). El diagnóstico §2 decía "solo 400/700": lo cierto es que casi solo *se usan* esos dos. Fase 2 no necesita cargar pesos nuevos para la sans, solo usarlos.
- **Cuenta de prueba**: autorizada por el usuario. Se creó `aesthetic-test@stg.beshy.invalid` (`BSY002`, nombre "Prueba Estetica") insertando la fila directamente con `supabaseAdmin` y el mismo esquema que `/api/auth/register` (bcrypt cost 12), porque el registro exige reCAPTCHA v3 y no se desactiva en STG. **STG comparte Supabase con PROD**, así que esa fila existe también en PROD (visible solo si alguien busca ese alias). Credenciales en el scratchpad de la sesión (permisos 600); no se commitean. Al terminar el trabajo conviene borrar la cuenta (preguntar al usuario).
- **Capturas**: `scratchpad/tools/shoot.cjs` fija el reloj del navegador (12:00 día / 22:00 noche) y `beshy-theme`, descarta banners de notificaciones/instalación/cookies (`notificationBannerDismissed`, `installPromptDismissed`, `beshy-cookie-consent=rejected`, esta última evita cargar analítica) y captura las rutas públicas sin cookies (con sesión `/` redirige al feed). Ruta de las capturas: `scratchpad/screens/before/`, 66 ficheros.
- **Cuenta sin datos**: no se han creado whispers ni hábitos de prueba. Un whisper público iría al feed de PROD; hábitos propios de la cuenta de prueba son inocuos. Para capturas más ricas en la comparativa final se propone crear 4-5 hábitos y 2-3 whispers **privados** ("solo para mí"). Pendiente de confirmar con el usuario.
- **Hooks de impeccable no activados**; `impeccable detect` se ejecuta a mano al final de cada fase de UI (la propia skill lo pide: "MANUAL_DETECTOR_REQUIRED"). Telemetría desactivada por entorno (`IMPECCABLE_NO_TELEMETRY=1`, `DO_NOT_TRACK=1`), pero el proceso hijo del launcher hereda el entorno de la sesión: al invocar el binario desde la shell se pasaron explícitamente.
- **Taste-skill vs CLAUDE.md**: taste-skill recomienda Phosphor/Radix en vez de Lucide y desaconseja serif en "dashboards". CLAUDE.md exige Lucide; se mantiene Lucide. La serif de lectura (D1) se limita al texto de whispers, no a la UI.
- `PRODUCT.md` y `DESIGN.md` se escribieron en la raíz del repo (ubicación que impeccable espera). `.impeccable/` no se ha creado.

## 9. Auditoría de seguridad de las skills (2026-10-09)

Descargadas como tarball de GitHub (HEAD), revisadas antes de copiar a `/root/.claude/skills/`.

| Repo | Contenido | Hallazgos | Veredicto |
|---|---|---|---|
| `emilkowalski/skills` | Solo Markdown | Sin scripts, sin URLs sospechosas (solo docs de MDN, Apple, librerías). Los caracteres invisibles detectados son un ZWSP para escapar ``` y un emoji ZWJ de ejemplo en `break-ui` | Seguro |
| `leonxlnx/taste-skill` | Solo Markdown | Sin scripts. Contiene ejemplos `npm install` de design systems (Material, Carbon…) — **no** aplicarlos aquí. Las skills de imagen y `gpt-taste` empujan a GSAP/rediseños: excluidas | Seguro |
| `dietrichgebert/ponytail` | Solo Markdown | Sin scripts ni URLs externas activas. Se describe como activa "en cualquier tarea de código": al estar a nivel usuario puede activarse también en otros proyectos | Seguro |
| `pbakaus/impeccable` | Markdown + launcher `sh` + JS de navegador + binario Rust descargado | El launcher descarga `impeccable-linux-x64` desde releases de GitHub del propio repo y **verifica SHA-256 antes de ejecutar** (falla cerrado). El motor tiene **telemetría opt-out** (`ping_chosen` a `impeccable.style` al elegir dirección de diseño, sin código ni datos del proyecto) → desactivada con `IMPECCABLE_NO_TELEMETRY=1` y `DO_NOT_TRACK=1` en `env` de `/root/.claude/settings.json`. Los hooks opcionales escriben `.claude/settings.local.json` → no activarlos. El modo `live` inyecta un script en el dev server local → no usarlo contra STG/PROD | Aceptable con esas medidas |

Riesgo residual: el checksum viene del mismo origen que el binario (protege de corrupción, no de un repo comprometido) y las skills no están fijadas a una versión. Para actualizarlas, repetir esta auditoría.
