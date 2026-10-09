---
name: BESHY Whisper
description: Diario anónimo con hábitos y comunidad, en dos temas, día crema y noche marrón.
colors:
  day-bg: "#F5F0E1"
  day-ink: "#4A2E1B"
  night-bg: "#2D1E1A"
  night-ink: "#F5F0E1"
  night-raised: "#3A2723"
  prompt-muted: "#8A7B6C"
  day-sunken: "#E5E0D1"
  white: "#FFFFFF"
  streak-amber: "#fbbf24"
  streak-amber-deep: "#f59e0b"
  landing-orange: "#ea580c"
  danger-default: "#ef4444"
  success-default: "#22c55e"
typography:
  display:
    fontFamily: "Montserrat, sans-serif"
    fontWeight: 700
  body:
    fontFamily: "Montserrat, sans-serif"
    fontWeight: 400
  label:
    fontFamily: "Montserrat, sans-serif"
    fontWeight: 500
rounded:
  md: "8px"
  lg: "12px"
  xl: "16px"
  2xl: "24px"
  full: "9999px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  button-primary-day:
    backgroundColor: "{colors.day-ink}"
    textColor: "{colors.day-bg}"
    rounded: "{rounded.full}"
    padding: "12px 24px"
  button-primary-night:
    backgroundColor: "{colors.night-ink}"
    textColor: "{colors.night-bg}"
    rounded: "{rounded.full}"
    padding: "12px 24px"
  segmented-control-day:
    backgroundColor: "{colors.day-sunken}"
    textColor: "{colors.day-ink}"
    rounded: "{rounded.lg}"
  card-night:
    backgroundColor: "{colors.night-raised}"
    textColor: "{colors.night-ink}"
    rounded: "{rounded.lg}"
---

# Design System: BESHY Whisper

> Documento del sistema **actual** (modo scan, 2026-10-09), generado antes del refresco estético. Describe lo que el código hace hoy, incluidas sus inconsistencias, para que `docs/PLAN_ESTETICA.md` parta de hechos. Se actualiza en cada fase.

## Overview

Interfaz cálida y sobria de dos temas que siguen el ritmo del día: **día** (crema `#F5F0E1`, tinta marrón `#4A2E1B`) y **noche** (marrón oscuro `#2D1E1A`, tinta crema). Es una paleta casi monocroma de dos colores intercambiados; la jerarquía se construye con relleno sólido frente a superficie tenue, no con color. Una sola familia tipográfica, Montserrat, y radios muy redondeados (píldoras y tarjetas suaves).

La app (modo Operate) y la landing/precios (modo Persuade) hoy hablan **dos lenguajes visuales distintos**: la app es marrón/crema; la landing usa degradados naranja-ámbar, iconos con degradado verde/violeta/rosa y fondos con resplandor. Parecen dos marcas.

## Colors

- **Fundacionales**: `day-bg`/`day-ink` y `night-bg`/`night-ink`. Se aplican con 847, 711 y 133 literales hex repartidos por los `.tsx` y como variables `--app-*` en `globals.css` (infrautilizadas).
- **Muted**: `prompt-muted #8A7B6C` para texto secundario; `night-raised #3A2723` y `day-sunken #E5E0D1` aparecen con pequeñas variantes (`#382723`, etc.).
- **Fuera de paleta**: 479 usos de clases de color por defecto de Tailwind (`text-gray-500` ×32, `text-red-500` ×31, `bg-red-500` ×22, `bg-red-100` ×19, `text-green-700`, `bg-amber-400`…), más el azul nativo del checkbox, el blanco/negro del banner de instalación y los degradados de la landing (`from-amber-400 to-orange-500`, `indigo→purple`, `green→teal`, `pink→rose`).
- **Estado**: rojo para errores y badges, verde para éxito, ámbar para rachas/retos: todos Tailwind por defecto, ninguno derivado de la paleta.

## Typography

Montserrat vía `next/font` con pesos 400–700 cargados, pero el uso real se concentra en 400 y 700. El wordmark "Whisper" usa una variante con la W caligráfica del logo. Sin escala tipográfica definida: tamaños sueltos de Tailwind. Subtítulos en mayúsculas pequeñas ("HÁBITOS DIARIOS"). El contenido del whisper (texto íntimo del usuario) usa la misma fuente que los botones. El detector marca Montserrat como fuente sobreusada.

## Layout

Móvil primero. Barra de navegación inferior de 5 elementos (Feed, Hábitos, botón central "W", Mensajes, Perfil) con safe areas, y barra lateral de 80px desde `lg`. Contenido en columna centrada. La cabecera del feed (logo grande + wordmark + subtítulo + dos botones) ocupa ~45% del primer viewport en 375×812, empujando los whispers bajo el pliegue. "Mi perfil" y "Crear" duplican la navegación inferior en móvil.

## Elevation & Depth

Sombras genéricas (`shadow-lg` ×40, `shadow-md` ×18, `shadow-xl`/`2xl` ×9 cada una), negras y sin tinte. La barra inferior y las tarjetas se separan por borde fino y sombra suave. En noche las tarjetas se elevan con un tono de marrón algo más claro.

## Shapes

Mezcla sin sistema: `rounded-lg` ×216, `rounded-full` ×151, `rounded-xl` ×65, `rounded-md` ×43, `rounded-2xl` ×20. Píldoras para botones principales y chips; tarjetas con 12-16px; contenedores punteados (`border-dashed`) para "Reto semanal" y "Nuevo hábito".

## Components

- **Botón principal**: píldora rellena de tinta con texto del color de fondo (invertido por tema).
- **Segmented control** (Todos/Siguiendo, Tracker/Progreso/Comunidad, Todos/Hoy): superficie hundida con opción activa rellena; tres implementaciones distintas.
- **Tarjeta de whisper / hábito**: superficie elevada, avatar o icono Lucide, meta en gris tenue.
- **Navegación**: iconos Lucide con etiqueta; estado activo con fondo tenue (no uniforme entre Feed y Hábitos).
- **Feedback**: `button:active { scale(.98) }` global; toasts implementados a mano en 4 lugares; banners de notificaciones e instalación que ocupan el primer viewport.

## Do's and Don'ts

- **Do** conservar la paleta crema/marrón/noche y el cambio día-noche como identidad.
- **Do** usar iconos Lucide vía `AppIcon` para todo icono funcional.
- **Don't** introducir colores por defecto de Tailwind ni degradados ajenos a la paleta en la app.
- **Don't** añadir mecánicas de enganche (contadores estridentes, urgencia): el producto se posiciona "sin dopamina".
- **Don't** usar `isDay` calculado con el reloj local para decidir el *tema* en una página: el tema lo decide `ThemeContext` (la franja DÍA/NOCHE de un whisper sí depende de la hora).
