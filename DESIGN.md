---
name: BESHY Whisper
description: Diario con hábitos y comunidad en modo "No Dopamine". Blanco y negro tipo e-reader, cero ruido visual.
colors:
  day-canvas: "#ECECEC"
  day-ink: "#121212"
  day-field: "#FFFFFF"
  night-canvas: "#202020"
  night-ink: "#ECECEC"
  night-field: "#2C2C2C"
  pure-black: "#000000"
  pure-white: "#FFFFFF"
typography:
  display:
    fontFamily: "Geist, system-ui, sans-serif"
    fontWeight: 600
  body:
    fontFamily: "Geist, system-ui, sans-serif"
    fontWeight: 400
  label:
    fontFamily: "Geist, system-ui, sans-serif"
    fontWeight: 500
  reading:
    fontFamily: "Literata, Georgia, serif"
    fontWeight: 400
rounded:
  lg: "8px"
  xl: "12px"
  full: "9999px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  button-primary-day:
    backgroundColor: "{colors.day-ink}"
    textColor: "{colors.day-canvas}"
    rounded: "{rounded.full}"
    padding: "12px 24px"
  button-primary-night:
    backgroundColor: "{colors.night-ink}"
    textColor: "{colors.night-canvas}"
    rounded: "{rounded.full}"
    padding: "12px 24px"
  sheet-night:
    backgroundColor: "{colors.night-field}"
    textColor: "{colors.night-ink}"
    rounded: "{rounded.xl}"
---

# Design System: BESHY Whisper — No Dopamine Mode

> Sistema vigente desde 2026-10-09 (rama `feature/no-dopamine-mode`). Plan y justificación en
> `docs/PLAN_NO_DOPAMINE.md`. Los tests `src/app/__tests__/theme-tokens.test.ts` y
> `monochrome-guard.test.ts` hacen cumplir las reglas de color, contraste y movimiento.

## Overview

Un libro electrónico, no una red social. Gris, negro y blanco: el gris es la marca. **Día**: mesa gris `#ECECEC`, páginas blancas `#FFFFFF` y tinta `#121212`. **Noche**: carbón `#202020` (no negro profundo, apto para todos los públicos), superficies `#2C2C2C` y tinta `#ECECEC`. El contenido (whispers, hábitos, escritura, bandeja) va en hojas `bg-field rounded-xl` sobre el fondo gris; la navegación y las cabeceras son `bg-field/90` con blur. Sin colores de marca, de estado ni de categoría. La identidad es tipográfica (Geist para la interfaz, Literata para lo que escribe el usuario) y el logo W en tinta.

## Colors

- Tokens como canales RGB en `globals.css` (`--ink-rgb`, `--canvas-rgb`, `--field-rgb`, `--ink-hover-rgb`), expuestos en Tailwind como `ink`, `canvas`, `field` e `ink-hover` con soporte de opacidad.
- **Escala de texto**: `text-ink` (principal), `text-ink/70` (secundario), `text-ink/60` (metadatos, el mínimo para texto legible, ≥4,7:1). `/40` solo para elementos decorativos o deshabilitados.
- **Superficies**: hojas de contenido `bg-field rounded-xl` sobre `canvas` gris; separadores `border-ink/10`; rellenos sutiles `bg-ink/5`.
- **Estados sin color**: error = icono `CircleAlert` + texto `font-medium`; éxito = `Check` + texto; destructivo = botón con borde y confirmación.
- **Imágenes** de interfaz en escala de grises (`img:not([data-color])`). La foto propia al editar el perfil conserva el color.
- Los colores de hábito/iniciativa se guardan en BD pero no se pintan.

## Typography

- **Geist** (`font-sans`) en toda la interfaz, con pesos 400/500 y 600 en títulos.
- **Literata** (`font-reading text-reading`, 18/1.6) para el contenido de whispers, textareas de escritura, citas y recuerdos, con un ancho máximo de `65ch`.
- **Escala**: `text-title` (24, −0.02em), `text-heading` (18), `text-meta` (13). Como máximo 3 tamaños y 2 pesos por pantalla.
- Sin mayúsculas decorativas y con `tabular-nums` en las cifras.

## Layout

- Móvil primero.
- Cabecera compacta de 48px y barra inferior de 5 destinos, ambas con `bg-canvas/85 backdrop-blur` y una línea fina.
- El destino activo se marca con una línea de tinta de 2px; los inactivos van en `text-ink/60`.
- Feed y listas separadas por líneas finas (páginas de un libro), en lugar de pilas de tarjetas.
- Como máximo un aviso a la vez (`NoticeSlot`: offline > notificaciones > instalar > reto).

## Elevation & Depth

Sin sombras en tarjetas ni botones. Solo `shadow-sheet` para modales y hojas inferiores.

## Shapes

- `rounded-lg` (8px) en controles, `rounded-xl` (12px) en hojas y `rounded-full` en botones principales, chips y avatares.
- Prohibido: degradados, `border-l-4`, bordes discontinuos y orbes o partículas.

## Components

- **Botón principal**: píldora rellena de tinta con texto del color de fondo.
- **Botón secundario**: texto, o borde `border-ink`.
- **Pestañas y segmentados**: etiquetas de texto con la activa subrayada (2px).
- **Check de hábito** (`HabitCheck`): círculo con borde que se rellena con tinta y dibuja ✓ en 200ms.
- **Escritura**: página sin caja, la pregunta del día como placeholder, "Modo guiado" opcional (mañana: gratitud, intención, afirmación; noche: tres cosas buenas, qué mejorar) y "Más opciones" plegado.
- **Contadores**: no se muestran likes ni reposts en los whispers ajenos (`SHOW_PUBLIC_COUNTS`). Las rachas y las insignias son texto sobrio.

## Motion

- Solo movimiento funcional, de 150–200ms: aparición con fade + 4px, pestañas y check.
- Sin bucles, confeti, `scale` al pulsar ni `transition-all`.
- `hoverOnlyWhenSupported` está activo.
- Con `prefers-reduced-motion`, todo pasa a ~0ms.

## Do's and Don'ts

- **Do** construir la jerarquía con peso, tamaño, opacidad de tinta y espacio.
- **Do** preguntarse en cada elemento si ayuda a escribir, leer o completar algo; si no ayuda, se quita.
- **Do** usar Lucide (stroke 1.5) solo en acciones y navegación.
- **Don't** introducir ningún color con croma, degradados, sombras de tarjeta ni animaciones en bucle (lo bloquea un test).
- **Don't** añadir mecánicas de enganche: contadores públicos, celebraciones, urgencia.
- **Don't** usar `isDay` calculado con el reloj para el *tema*. El tema lo decide `ThemeContext`; la franja DÍA/NOCHE de un whisper sí depende de la hora.
