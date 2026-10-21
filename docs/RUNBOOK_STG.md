# Runbook: desplegar a STG

Este documento es solo para **STG** (`beshy-whisper-staging`, puerto 4001,
`staging.whisper.beshy.es`). No contiene ni debe contener pasos para PROD.

> Contexto completo, reglas de aislamiento y por qué existen en
> `docs/PLAN_MVP_MONETIZACION.md` §3.

## Antes de nada

1. Confirma que estás operando sobre `/home/beshy/beshy-whisper-staging`, **no**
   sobre `/home/beshy/beshy-whisper` (ese es PROD).
2. Todos los procesos corren como el usuario del sistema `beshy`. Si tu sesión es
   root, antepón `sudo -u beshy` a cada comando de git/pm2 de abajo — si no, dejas
   ficheros con propietario `root` en un checkout que PM2 ejecuta como `beshy`.

## Desplegar una rama a STG

```bash
cd /home/beshy/beshy-whisper-staging

# 1. Trae la rama que quieres probar. Si viene de un checkout local (p. ej. el
#    de PROD) en vez de GitHub, puedes traerla directamente por filesystem sin
#    tocar el remoto "origin" ni hacer push a nadie:
sudo -u beshy git fetch /home/beshy/beshy-whisper feature/mvp-fase-0:refs/localdev/mvp-fase-0

# 2. Colócate en esa rama (o mergéala a tu main local de STG, lo que prefieras;
#    lo importante es que quede claro qué commit está corriendo)
sudo -u beshy git -C /home/beshy/beshy-whisper-staging checkout -B main refs/localdev/mvp-fase-0

# 3. Dependencias y build
sudo -u beshy bash -c 'cd /home/beshy/beshy-whisper-staging && pnpm install --frozen-lockfile && pnpm run build'

# 4. Recarga el proceso (reload, no restart, para no tumbar el puerto si algo va mal)
sudo -u beshy pm2 reload beshy-whisper-staging

# 5. Verifica
curl -s -H "Host: staging.whisper.beshy.es" http://127.0.0.1:4001/api/health
```

Si `staging.whisper.beshy.es` ya resuelve por DNS y hay certificado, también:

```bash
curl -s https://staging.whisper.beshy.es/api/health
```

## Cambios en `ecosystem.config.js`

`pm2 reload/restart <nombre>` **no relee** `ecosystem.config.js`. Si tocas ese
fichero (puerto, límites de memoria, script, env_file):

```bash
sudo -u beshy pm2 delete beshy-whisper-staging
sudo -u beshy pm2 start /home/beshy/beshy-whisper-staging/ecosystem.config.js --only beshy-whisper-staging
sudo -u beshy pm2 save
```

Verifica después con `sudo -u beshy pm2 jlist` que el cambio está vivo, no solo
escrito en el fichero (ver los comentarios de cabecera de `ecosystem.config.js`
para el porqué — hay incidentes reales documentados ahí).

## Nuevas migraciones de base de datos

STG comparte hoy el mismo proyecto Supabase que PROD (regla temporal, ver plan
§3). Antes de aplicar cualquier fichero nuevo de `supabase/migrations/`:

1. Confirma que es **aditivo puro**: `CREATE TABLE IF NOT EXISTS`, columnas
   nuevas `NULL`/con `DEFAULT`. Nunca `DROP`, `ALTER TYPE`, `RENAME`, ni tocar
   políticas RLS de tablas que ya reciben tráfico real.
2. Aplícalo desde el SQL Editor del proyecto Supabase (no hay proyecto STG
   separado todavía, así que esto se aplica contra la misma base que usa PROD:
   revísalo dos veces).
3. Anota en `docs/PLAN_MVP_MONETIZACION.md` (sección Progreso) qué migración se
   aplicó y cuándo.

Este repo no tiene acceso de gestión (MCP/API) al proyecto Supabase real de
BESHY Whisper — solo las claves REST de `.env.local` (anon + service_role).
Aplicar una migración es siempre una acción manual en el SQL Editor.

## Crons de billing (trial y aviso de renovación)

Dos endpoints idempotentes, protegidos con `Authorization: Bearer $CRON_SECRET`
(el `CRON_SECRET` **de STG**, el de su `.env.local`, no el de PROD). Lógica en
`src/lib/billing-lifecycle.ts`:

- `/api/cron/trial-expiry`: baja a Base los trials propios vencidos (sin
  Stripe), registra `trial_expired` y avisa; además envía una sola vez el aviso
  "tu prueba termina en N días" cuando quedan ≤ 3 días.
- `/api/cron/renewal-reminders`: aviso legal de renovación (Ley 10/2025, art.
  97.1.p TRLGDCU) a las suscripciones de Stripe activas que renuevan en ≤ 16
  días, una vez por periodo. Debe correr **una vez al día**: la ventana de 16
  días con ejecución diaria garantiza ≥ 15 días de antelación.

Requisito previo: aplicar `supabase/migrations/20261014000004_billing_lifecycle.sql`
(columnas `trial_ending_notified_at`, `trial_expired_notified_at`,
`renewal_notified_period_end`, `interval`). Sin ella ambos crons fallan en la
consulta, lo loguean y no procesan nada.

El secreto no va en la línea de crontab (sería visible en `ps` y en
`crontab -l`): va en un fichero de cabecera `600` del usuario `beshy` que curl
lee con `-H @fichero`:

```bash
sudo -u beshy mkdir -p -m 700 /home/beshy/.config/beshy-whisper-staging
sudo -u beshy bash -c 'umask 077; printf "Authorization: Bearer %s\n" "$(grep -E "^CRON_SECRET=" /home/beshy/beshy-whisper-staging/.env.local | cut -d= -f2-)" > /home/beshy/.config/beshy-whisper-staging/cron-auth-header'
sudo -u beshy chmod 600 /home/beshy/.config/beshy-whisper-staging/cron-auth-header
```

Líneas para `sudo -u beshy crontab -e` (**no instaladas todavía**; horario de
Madrid vía `CRON_TZ`):

```cron
CRON_TZ=Europe/Madrid
5 9 * * * curl -fsS -m 60 -X POST -H "Host: staging.whisper.beshy.es" -H @/home/beshy/.config/beshy-whisper-staging/cron-auth-header http://127.0.0.1:4001/api/cron/trial-expiry > /dev/null
10 9 * * * curl -fsS -m 60 -X POST -H "Host: staging.whisper.beshy.es" -H @/home/beshy/.config/beshy-whisper-staging/cron-auth-header http://127.0.0.1:4001/api/cron/renewal-reminders > /dev/null
```

Prueba manual (misma cabecera, ve la respuesta JSON con los contadores):

```bash
sudo -u beshy curl -sS -X POST -H "Host: staging.whisper.beshy.es" -H @/home/beshy/.config/beshy-whisper-staging/cron-auth-header http://127.0.0.1:4001/api/cron/trial-expiry
```

En STG `PUSH_ENABLED=false`: los avisos se registran en la tabla
`notifications` pero no sale ningún push.

## Cron de fin de sesión de foco

`/api/cron/focus-ends` (lógica en `src/lib/focus-end-notices.ts`) envía un push
"Sesión completada" (tipo `focus_end`, desactivable en el perfil) a las sesiones
de foco con duración que siguen en marcha (no en pausa) y cuyo final previsto
cayó en los últimos 10 minutos. Una vez por sesión: lo marca en
`focus_sessions.end_notified_at`. No cierra la sesión; la cierra la persona.

Requisito previo: aplicar `supabase/migrations/20261021000005_focus_end_notice.sql`
(en STG: `supabase/APLICAR_STG_4.sql`). Sin ella el endpoint responde 200 con
`skipped: "column_missing"`, lo avisa una vez en el log y no envía nada.

Línea para `sudo -u beshy crontab -e` (**no instalada todavía**; cada minuto,
misma cabecera de auth que los crons de billing):

```cron
* * * * * curl -fsS -m 50 -X POST -H "Host: staging.whisper.beshy.es" -H @/home/beshy/.config/beshy-whisper-staging/cron-auth-header http://127.0.0.1:4001/api/cron/focus-ends > /dev/null
```

## No hagas esto en STG

- `sudo -u beshy pm2 reload/restart/delete beshy-whisper` (sin `-staging`): eso
  es PROD.
- `git pull`/`git push` contra `origin` sin que te lo pidan explícitamente:
  STG puede recibir ramas directamente del checkout local de PROD (ver arriba),
  sin pasar por GitHub.
- Poner claves `live` de Stripe, o cualquier clave de PROD, en el `.env.local`
  de STG.
- Invitar a testers reales o generar contenido público antes del GATE descrito
  en el plan (proyecto Supabase separado).
