# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

PWA mobile-first (instalable, service worker, safe areas). Mobile web sigue siendo `web`; no hay app nativa.

## Users

Dos audiencias por igual (confirmado por el responsable del producto):

- Personas que usan Whisper como **diario íntimo y anónimo**: escriben un "whisper" por franja del día (DÍA y NOCHE), sobre todo desde el móvil.
- Personas que buscan **accountability y constancia**: rachas, hábitos con niveles e insignias, iniciativas grupales y retos creados por admins.

Producto híbrido: ninguna de las dos domina sobre la otra. El diseño no puede sacrificar la intimidad de la escritura por la energía de la comunidad, ni al revés.

## Product Purpose

Red social de journaling anónimo con hábitos y comunidad en un solo sitio: whispers diarios (DÍA/NOCHE), likes, reposts, seguidores, mensajes directos 1:1 con follow mutuo, objetivos diarios, tracker de hábitos (daily/weekly, niveles, insignias 21d/90d, partners), rachas, iniciativas grupales (chat, check-ins, stats), retos, manifestaciones/afirmaciones, timer de foco, búsqueda de usuarios, perfil (foto + bio), push notifications con preferencias granulares y exportación de whispers como imagen/PDF. Hay modo invitado y panel de administración. Modelo freemium en validación (Stripe en STG).

## Positioning

Diario + hábitos + comunidad en un único lugar (confirmado). La landing lo formula como "la red social productiva, sin dopamina": un whisper por franja, sin scroll infinito y sin puntos. Esa renuncia deliberada a la mecánica de enganche es parte de la identidad y el diseño debe respetarla (sin patrones de atención: nada de contadores que gritan, confeti constante ni urgencia artificial).

## Operating Context

- Ritual de dos franjas: la app cambia entre tema **día** (crema) y **noche** (marrón oscuro) según la hora o preferencia manual.
- Uso corto y frecuente, normalmente en móvil, a menudo de noche y a oscuras.
- Contenido generado por usuarios (alias, textos largos, emoji), que el diseño debe soportar en el peor caso.
- Idioma de la interfaz: español.

## Capabilities and Constraints

- Next.js 15 (App Router), React 18, Tailwind CSS 3, Lucide para iconos funcionales (vía `AppIcon`); emojis solo en contenido de usuario, push e imágenes generadas.
- Reglas del repo en `CLAUDE.md` mandan sobre cualquier guía de diseño externa (sin `any`, imports `@/`, logger, tests, responsive mobile-first, seguridad).
- Las plantillas de imagen/PDF (`src/utils/image-templates.ts`, `/api/generate-pdf`) se renderizan fuera de la app con HTML propio y quedan fuera del sistema de tokens.
- Despliegue: PROD (`whisper.beshy.es`) no se toca sin aprobación; el trabajo de diseño se valida solo en STG (`staging.whisper.beshy.es`), que comparte Supabase con PROD.
- Pendiente de decidir: acento secundario, tipografía de lectura para whispers, alcance del rediseño de landing (ver `docs/PLAN_ESTETICA.md` §5).

## Brand Commitments

- Nombre: **BESHY Whisper**. Logo "Bw" en burbuja de pensamiento y la "W" de whisper, ambos existentes en `public/`.
- Paleta fundacional: crema `#F5F0E1`, marrón `#4A2E1B`, noche `#2D1E1A`. Es la identidad de la app y se conserva.
- Tono: íntimo, sereno, en tuteo y sin hype.

## Evidence on Hand

- Capturas del estado actual (móvil 375, tablet 768, escritorio 1280; día y noche) y detector mecánico de impeccable en el historial de trabajo de `docs/PLAN_ESTETICA.md` §8.
- Capturas de referencia en `docs/screenshots/`.
- No se declaran métricas, testimonios ni cifras de usuarios: la landing muestra contadores en 0+ en STG.
